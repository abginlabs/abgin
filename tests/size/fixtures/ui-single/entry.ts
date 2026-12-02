// One function of one module of @abgin/ui: no other module may come with it.
import { tabbable } from "@abgin/ui/focus";

document.documentElement.dataset["tabbable"] = String(tabbable(document.body).length);
