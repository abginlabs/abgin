// Every widget with a script, started by the parent.
import { start } from "@abgin/widgets";
import { analogClock } from "@abgin/widgets/analog-clock";
import { digitalClock } from "@abgin/widgets/digital-clock";
import { month } from "@abgin/widgets/month";
import { sunMoon } from "@abgin/widgets/sun-moon";
import { worldClocks } from "@abgin/widgets/world-clocks";

start(analogClock, digitalClock, month, sunMoon, worldClocks);
