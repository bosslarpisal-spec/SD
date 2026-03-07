import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import connectDB from "@/lib/mongodb";
import User from "@/models/User";

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        await connectDB();
        const user = await User.findOne({ email: credentials.email });

        if (!user) return null;

        // Google-only account — no password stored
        if (!user.password) {
          throw new Error("This account was created with Google. Please use Sign In with Google.");
        }

        const valid = await bcrypt.compare(credentials.password, user.password);
        if (!valid) return null;

        return {
          id:    user._id.toString(),
          name:  user.name,
          email: user.email,
          image: user.image ?? "",
        };
      },
    }),
  ],

  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "google") {
        await connectDB();
        const existing = await User.findOne({ email: user.email });
        if (!existing) {
          await User.create({
            name:     user.name,
            email:    user.email,
            provider: "google",
          });
        }
      }
      return true;
    },

    async jwt({ token, user, trigger, session: updateData }) {
      // Handle session updates (e.g. after profile save)
      if (trigger === "update" && updateData) {
        if (updateData.name)              token.name  = updateData.name;
        if (updateData.image !== undefined) token.image = updateData.image;
      }
      if (user) {
        token.id    = user.id;
        token.name  = user.name;
        token.email = user.email;
        token.image = (user as any).image ?? token.image ?? "";
      }
      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id    = token.id;
        session.user.name           = token.name as string;
        session.user.email          = token.email as string;
        (session.user as any).image = (token.image as string) ?? "";
      }
      return session;
    },
  },

  session: { strategy: "jwt" },
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: "/login" },
};