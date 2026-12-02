// One function through the root entry of @abgin/core: nothing else may be left of it.
import { readPrefix } from "@abgin/core";

document.documentElement.dataset["prefix"] = readPrefix(document.documentElement);
