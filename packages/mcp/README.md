# @abgin/mcp

Your AI assistant knows many libraries by heart, and Abgin is new. With this server it can look things up, instead of
guessing a class that doesn't exist.

## Add it

**Claude Code:** type this once.

```sh
claude mcp add abgin -- npx -y @abgin/mcp
```

**Cursor:** put this into `.cursor/mcp.json`. Most other assistants read the same lines from a file of their own.

```json
{
  "mcpServers": {
    "abgin": { "command": "npx", "args": ["-y", "@abgin/mcp"] }
  }
}
```

**VS Code:** put this into `.vscode/mcp.json`.

```json
{
  "servers": {
    "abgin": { "command": "npx", "args": ["-y", "@abgin/mcp"] }
  }
}
```

**Codex:** put this into `~/.codex/config.toml`.

```toml
[mcp_servers.abgin]
command = "npx"
args = ["-y", "@abgin/mcp"]
```

The first start loads the package, which can take half a minute. [More about it](https://abgin.dev/mcp/) is on the website.

Then ask for a page, and say what it is for:

> Build the page of one order with Abgin. People check where their order is, change the address, or cancel it.

## What it can ask

| Tool | What it answers |
| --- | --- |
| `abgin_start` | How Abgin gets into this project, for Laravel, React, Vue and nine more, and the rules for its pages |
| `abgin_find` | Which component does what you want, such as “pick a date” or “bar at the bottom of a phone” |
| `abgin_read` | The exact code, all classes and the settings of a component, a widget or a guide |
| `abgin_look` | The six styles and the themes, and what each one suits |
| `abgin_check` | What is wrong in a page: classes, properties and settings that don't exist, buttons and fields without a name. It also points at colors and gaps written by hand, and at a second filled button |

The check reads HTML, JSX, Vue, Svelte, Astro, Blade and Django templates, and CSS. It reads code and can't see the page,
so look at the result too.

## Your files stay with you

The server runs on your computer. It reads the files you want checked, changes none of them, and sends nothing over the
network. What it knows about Abgin is inside the package. It needs Node.js 22.12 or newer.

It answers for its own version of Abgin. When your project has another one, it says so. To stay on one version, write it
behind the name, such as `@abgin/mcp@<version>`.

## License

MIT
