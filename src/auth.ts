import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { getDb } from "@/lib/db";
import { allowAttempt } from "@/lib/rate-limit";

const dummyHash = "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

export const { handlers, auth, signIn, signOut } = NextAuth({
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const email = typeof credentials.email === "string" ? credentials.email.trim().toLowerCase() : "";
        const password = typeof credentials.password === "string" ? credentials.password : "";

        if (!email || email.length > 254 || !password || Buffer.byteLength(password) > 72) {
          return null;
        }
        if (!(await allowAttempt("login", email, 10, 15))) {
          return null;
        }

        const user = await getDb().user.findUnique({ where: { email } });
        const matches = await compare(password, user?.passwordHash ?? dummyHash);

        return user && matches ? { id: user.id, email: user.email } : null;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      if (!token.sub) return null;

      const current = await getDb().user.findUnique({ where: { id: token.sub }, select: { sessionVersion: true } });
      if (!current) return null;
      if (user) token.sessionVersion = current.sessionVersion;
      if (token.sessionVersion !== current.sessionVersion) return null;

      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;

      return session;
    },
  },
});
