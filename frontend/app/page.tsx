import { redirect } from "next/navigation";

/** The app is the chat. Signed-out visitors are sent on to /login by proxy.ts. */
export default function Home() {
  redirect("/chat");
}
