import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { prepareHandoff, verifyHandoff } from "./artifact.ts";
import { readApproval } from "./approval.ts";
import { assert, readJson } from "./contract.ts";
import { createDispatchRequest } from "./dispatch.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const records = fileURLToPath(new URL("../../docs/website-handoff/approvals/", import.meta.url));
const [command, ...args] = process.argv.slice(2);
const usage = [
  "pnpm handoff:prepare --mode documentation --approval <id> (--candidate <zip> | --retained <zip>) --out <new-directory>",
  "pnpm handoff:verify --approval <id> (--candidate <zip> | --retained <zip>) --artifact <directory>",
  "pnpm handoff:dispatch --dry-run --payload <json>",
].join("\n");

async function main() {
  if (args.length === 1 && args[0] === "--help") {
    console.log(usage);
    return;
  }
  if (command === "dispatch") {
    const { values } = parseArgs({
      args,
      options: { "dry-run": { type: "boolean" }, payload: { type: "string" } },
    });
    assert(values["dry-run"] && values.payload, "Dispatch requires --dry-run and a payload file.");
    console.log(
      JSON.stringify({ delivered: false, request: createDispatchRequest(readJson(values.payload)) }, null, 2),
    );
    return;
  }
  const preparing = command === "prepare";
  assert(preparing || command === "verify", usage);
  const { values } = parseArgs({
    args,
    options: {
      approval: { type: "string" },
      candidate: { type: "string" },
      retained: { type: "string" },
      mode: { type: "string" },
      out: { type: "string" },
      artifact: { type: "string" },
    },
  });
  assert(values.approval, "Select a reviewed approval record.");
  assert(
    preparing ? values.out && values.mode && !values.artifact : values.artifact && !values.out && !values.mode,
    usage,
  );
  const approval = readApproval(records, values.approval, process.env["ABGIN_HANDOFF_APPROVAL_SHA256"]);
  assert(!preparing || values.mode === approval.record.mode, "Requested mode differs from the trusted approval.");
  assert(
    approval.record.mode !== "release",
    "The production release entry point awaits a separately authorized publication evidence reader.",
  );
  const publicationDigest = process.env["ABGIN_HANDOFF_PUBLICATION_SHA256"];
  const options = {
    approval,
    ...(values.candidate === undefined ? {} : { candidate: values.candidate }),
    ...(values.retained === undefined ? {} : { retained: values.retained }),
    ...(publicationDigest === undefined ? {} : { publicationDigest }),
  };
  const result = preparing
    ? await prepareHandoff({ ...options, repository: root, destination: values.out! })
    : await verifyHandoff(values.artifact!, options);
  console.log(
    JSON.stringify({
      handoffId: result.manifest.handoffId,
      manifestDigest: result.manifestDigest,
      mode: result.manifest.mode,
      reused: "reused" in result && result.reused,
    }),
  );
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Handoff failed.");
  process.exitCode = 1;
}
