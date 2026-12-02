// Application demo: navigation and overlay components as an application uses them. Rows, menus, and pages are rendered again and
// again, behaviors are mounted by `@abgin/ui/auto`, and the glass loader draws what the appearance asks for. Public API only.
// `?software` accepts software WebGL renderers (CI).

import { configure, type Direction } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import type { SurfaceManifest } from "@abgin/glass";
import { componentMotion } from "@abgin/glass/components";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor } from "@abgin/glass/webgl";
import { autoInit } from "@abgin/ui/auto";
import { createToaster } from "@abgin/ui/toast";

interface Project {
  readonly id: number;
  readonly name: string;
  readonly status: "Active" | "Archived";
  readonly owner: string;
}

const scope = createScope();
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- the id is the type
const find = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element as T;
};
const loader = createGlassLoader({
  surfaces: (surfaces as SurfaceManifest).surfaces,
  backends: [createWebGLDescriptor({ allowSoftware: new URLSearchParams(location.search).has("software") })],
});
const { ready } = autoInit(scope);
componentMotion(() => loader.controller, scope);
const toaster = createToaster(scope);

const PAGE = 4;
const owners = ["Ada", "Grace", "سارا", "Linus"];
let projects: Project[] = [
  "Annual report",
  "Website",
  "وب‌سایت فارسی",
  "Mobile app",
  "Icon set",
  "Pricing page",
  "Help center",
  "Onboarding",
  "Newsletter",
  "Design tokens",
].map((name, i) => ({ id: i, name, status: i % 4 === 3 ? "Archived" : "Active", owner: owners[i % 4] ?? "" }));
let nextId = projects.length;
let page = 0;
let removing: Project | null = null;

const text = (value: string): string =>
  value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

const visible = (): Project[] => {
  const wanted = new FormData(find<HTMLFormElement>("filter")).getAll("status");
  return projects.filter((p) => wanted.includes(p.status));
};

function log(message: string): void {
  const item = document.createElement("li");
  item.dir = "auto";
  item.textContent = message;
  find("activity").prepend(item);
}

/** Everything is replaced, as a framework or a server may do. */
function draw(): void {
  const all = visible();
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  page = Math.min(page, pages - 1);
  find("rows").innerHTML = all
    .slice(page * PAGE, (page + 1) * PAGE)
    .map(
      (p) => `<tr>
        <th scope="row"><bdi>${text(p.name)}</bdi></th>
        <td><span class="badge badge-soft ${p.status === "Active" ? "badge-success" : "badge-neutral"}">${p.status}</span></td>
        <td><bdi>${p.owner}</bdi></td>
        <td><div class="dropdown dropdown-sm">
          <button type="button" class="btn btn-ghost btn-square" popovertarget="menu-${String(p.id)}" aria-haspopup="menu" aria-label="Actions of ${text(p.name)}"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><circle cx="3" cy="8" r="1.5" /><circle cx="8" cy="8" r="1.5" /><circle cx="13" cy="8" r="1.5" /></svg></button>
          <div class="dropdown-menu" popover id="menu-${String(p.id)}" role="menu" aria-label="Actions of ${text(p.name)}" data-placement="block-end end">
            <ul class="menu" role="none">
              <li role="none"><button type="button" class="menu-item" role="menuitem" data-action="details" data-id="${String(p.id)}"><bdi>Details</bdi></button></li>
              <li role="none"><button type="button" class="menu-item" role="menuitem" data-action="archive" data-id="${String(p.id)}"><bdi>${p.status === "Active" ? "Archive" : "Activate"}</bdi></button></li>
              <li role="separator"></li>
              <li role="none"><button type="button" class="menu-item" role="menuitem" data-action="delete" data-id="${String(p.id)}"><bdi>Delete…</bdi></button></li>
            </ul>
          </div>
        </div></td>
      </tr>`,
    )
    .join("");
  const button = (label: string, to: number, attributes = ""): string =>
    `<li><button type="button" data-page="${String(to)}"${attributes}>${label}</button></li>`;
  find("pages").innerHTML =
    button("Previous", page - 1, page === 0 ? " disabled" : "") +
    Array.from({ length: pages }, (_, i) =>
      button(String(i + 1), i, ` aria-label="Page ${String(i + 1)}"${i === page ? ' aria-current="page"' : ""}`),
    ).join("") +
    button("Next", page + 1, page === pages - 1 ? " disabled" : "");
}

scope.listen(find("filter"), "change", draw);
scope.listen(find("filter"), "submit", (event) => {
  event.preventDefault();
});
scope.listen(find("pages"), "click", (event) => {
  const target = (event.target as Element).closest<HTMLElement>("[data-page]");
  if (!target) return;
  page = Number(target.dataset["page"]);
  draw();
  // The button was replaced: focus goes on at the current page.
  find("pages").querySelector<HTMLElement>("[aria-current]")?.focus();
});
scope.listen(find("rows"), "click", (event) => {
  const item = (event.target as Element).closest<HTMLElement>("[data-action]");
  const project = projects.find((p) => String(p.id) === item?.dataset["id"]);
  if (!item || !project) return;
  switch (item.dataset["action"]) {
    case "details":
      find("details-text").textContent = `${project.name}: ${project.status}, ${project.owner}.`;
      // After the menu has closed, which this click does.
      setTimeout(() => {
        find("details").showPopover();
      });
      break;
    case "archive":
      projects = projects.map((p) =>
        p === project ? { ...p, status: p.status === "Active" ? "Archived" : "Active" } : p,
      );
      draw();
      log(`${project.name} changed.`);
      break;
    case "delete":
      removing = project;
      find("remove-text").textContent = `${project.name} and its files are deleted.`;
      find<HTMLDialogElement>("remove").showModal();
      break;
  }
});
scope.listen(find("remove"), "close", () => {
  const project = removing;
  removing = null;
  if (!project || find<HTMLDialogElement>("remove").returnValue !== "delete") return;
  const before = projects;
  projects = projects.filter((p) => p !== project);
  draw();
  find("main").focus();
  log(`${project.name} deleted.`);
  toaster.show({
    title: "Project deleted",
    message: project.name,
    action: {
      label: "Undo",
      onClick: () => {
        projects = before;
        draw();
        log(`${project.name} restored.`);
      },
    },
  });
});
const create = find<HTMLDialogElement>("create");
scope.listen(create, "close", () => {
  const form = find<HTMLFormElement>("create-form");
  const name = new FormData(form).get("name");
  form.reset();
  if (create.returnValue !== "create" || typeof name !== "string" || !name.trim()) return;
  create.returnValue = "";
  projects = [{ id: nextId++, name: name.trim(), status: "Active", owner: "Ada" }, ...projects];
  page = 0;
  draw();
  log(`${name} created.`);
  toaster.show({ message: `${name} created`, color: "success" });
});
scope.listen(find("settings-form"), "change", (event) => {
  const data = new FormData(event.currentTarget as HTMLFormElement);
  const appearance = data.get("appearance");
  configure({
    appearance: appearance === "standard" ? "standard" : "glass",
    quality: appearance === "lite" ? "lite" : null,
    theme: data.get("theme") as string,
    direction: data.get("direction") as Direction,
  });
});

/** A picture that is drawn here, so the page needs no file. */
async function photo(): Promise<string> {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1400, height: 500 });
  const x = canvas.getContext("2d");
  if (!x) return "";
  const gradient = x.createLinearGradient(0, 0, 1400, 500);
  gradient.addColorStop(0, "oklch(78% 0.1 200)");
  gradient.addColorStop(0.5, "oklch(60% 0.14 260)");
  gradient.addColorStop(1, "oklch(70% 0.15 20)");
  x.fillStyle = gradient;
  x.fillRect(0, 0, 1400, 500);
  x.strokeStyle = "rgb(255 255 255 / 0.5)";
  x.lineWidth = 3;
  for (let i = -500; i < 1400; i += 60) {
    x.beginPath();
    x.moveTo(i, 500);
    x.lineTo(i + 500, 0);
    x.stroke();
  }
  return new Promise((done) => {
    canvas.toBlob((blob) => {
      done(blob ? URL.createObjectURL(blob) : "");
    });
  });
}

void (async () => {
  const image = find<HTMLImageElement>("photo");
  image.src = await photo();
  await image.decode().catch(() => {});
  draw();
  await ready;
  document.documentElement.dataset["ready"] = "true";
})();
