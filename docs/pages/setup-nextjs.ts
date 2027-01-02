import { importStart, indent, jsx, setupPage } from "./kit/setup.ts";

export const page = setupPage({
  since: "0.11.0",
  name: "nextjs",
  title: "Next.js",
  source: "examples/README.md",
  lead: "The server sends the finished HTML, and the look is there with the first picture.",
  styles: `/* app/globals.css */
[[@import "@abgin/abgin/css";]]`,
  stylesNote: "It takes the place of the styles that a new app comes with.",
  scriptNote: "One small component starts it in the browser. All others can stay on the server.",
  script: [
    `// app/abgin.js
[["use client";]]

import { useEffect } from "react";
${importStart}

export function Abgin() {
  useEffect(() => {
    const abgin = start();
    return () => abgin.stop();
  }, []);
  return null;
}`,
    `// app/layout.js
import "./globals.css";
import { Abgin } from "./abgin";

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        [[<Abgin />]]
      </body>
    </html>
  );
}`,
  ],
  where: "app/page.js",
  check: (tabs) => `export default function Page() {
  return (
    <main>
      ${indent(jsx(tabs), 6)}
    </main>
  );
}`,
  samples: [
    {
      title: "A form with an action",
      note: "The button is busy while the server works. It is a client component.",
      codeOnly: true,
      code: `"use client";

import { useActionState } from "react";
import { save } from "./actions";

export function Subscribe() {
  const [error, action, [[pending]]] = useActionState(save, null);
  return (
    <form action={action} className="field">
      <label className="field-label" htmlFor="email">Email</label>
      <input className={error ? "input input-error" : "input"} id="email" name="email" />
      {error && <p className="field-error">{error}</p>}
      <button className="btn btn-primary" [[disabled={pending} aria-busy={pending}]]>Save</button>
    </form>
  );
}`,
    },
    {
      title: "A part that wakes up later",
      note: "React takes over what is in Suspense a little after the rest. Abgin waits for it.",
      codeOnly: true,
      code: `"use client";

import { useEffect, useState } from "react";

export function Later({ children }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return <div [[data-abgin-wait={ready ? undefined : ""}]]>{children}</div>;
}`,
    },
  ],
  app: `npx create-next-app@latest shop
cd shop
npm run dev`,
  points: [
    "A page with only classes needs no “use client”.",
    "If a cookie holds the choice of light or dark, write data-theme on the html element in the layout.",
    "In our examples, write className in the place of class, and htmlFor in the place of for.",
  ],
});
