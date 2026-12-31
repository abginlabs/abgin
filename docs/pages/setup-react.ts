import { indent, jsx, setupPage, start } from "./kit/setup.ts";

export const page = setupPage({
  since: "0.10.0",
  name: "react",
  title: "React",
  source: "examples/README.md",
  lead: "Every component is HTML with a class, so you write it as JSX. There is nothing to wrap.",
  styles: `/* src/index.css */
[[@import "@abgin/abgin/css";]]`,
  stylesNote: "It takes the place of the styles that a new app comes with.",
  script: `// src/main.jsx, at the end
${start}`,
  where: "src/App.jsx",
  check: (tabs) => `export default function App() {
  return (
    <>
      ${indent(jsx(tabs), 6)}
    </>
  );
}`,
  samples: [
    {
      title: "With state",
      note: "React keeps the value, Abgin draws the control.",
      codeOnly: true,
      code: `const [express, setExpress] = useState(false);

<label className="field-inline">
  <input className="toggle" type="checkbox" role="switch"
    [[checked={express} onChange={(event) => setExpress(event.target.checked)}]] />
  <span className="field-label">Express delivery</span>
</label>`,
    },
    {
      title: "A dialog",
      note: "The browser’s own dialog, opened by a ref.",
      codeOnly: true,
      code: `const rules = useRef(null);

<button className="btn" [[onClick={() => rules.current.showModal()}]]>House rules</button>

<dialog className="modal" [[ref={rules}]] aria-labelledby="rules">
  <form className="modal-box" method="dialog">
    <h2 className="modal-title" id="rules">House rules</h2>
    <p>The garden closes at sunset.</p>
    <div className="modal-actions">
      <button className="btn btn-primary">Got it</button>
    </div>
  </form>
</dialog>`,
    },
  ],
  app: `npm create vite@latest shop -- --template react
cd shop
npm install
npm run dev`,
  points: [
    "Tabs and menus that React adds later start by themselves.",
    "In our examples, write className in the place of class, and htmlFor in the place of for.",
    "Ready-made components, as a package for React, are coming.",
  ],
});
