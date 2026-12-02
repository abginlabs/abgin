// examples/vue: server-rendered HTML hydrated by createSSRApp; one composable starts the behaviors.

import { frameworkTests } from "./framework.ts";
import { STATIC } from "./helpers.ts";

frameworkTests(`${STATIC}/vue/dist/index.html`, "vue");
