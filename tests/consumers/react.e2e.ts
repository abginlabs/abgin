// examples/react: server-rendered HTML hydrated in Strict Mode; one effect starts the behaviors.

import { frameworkTests } from "./framework.ts";
import { STATIC } from "./helpers.ts";

frameworkTests(`${STATIC}/react/dist/index.html`, "react");
