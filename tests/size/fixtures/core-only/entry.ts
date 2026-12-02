// Core only: resolve the configuration of the document root. No CSS.
import { resolve } from "@abgin/core/config";

const config = resolve(document.documentElement);
document.documentElement.dataset["resolvedTheme"] = config.colorScheme ?? config.theme;
