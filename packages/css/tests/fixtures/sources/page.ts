type Color = "primary" | "error";

export const classes = (color: Color, large: boolean): string => ["btn", `btn-${color}`, large && "btn-lg"].filter(Boolean).join(" ");
export const defaults: readonly string[] = ["card", "btn-primary"];
