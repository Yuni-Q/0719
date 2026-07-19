export function hasConsumerRestart(logs, consumer) {
  return logs
    .split("\n")
    .some(
      (line) =>
        line.includes(`${consumer}:`) &&
        (line.includes("cache bypass, force executing") ||
          line.includes("Previous process hasn't exited")),
    );
}

export function listOwnedProcessTree(rootPid, processTable) {
  const children = new Map();
  for (const line of processTable.trim().split("\n")) {
    const [pidText, parentText] = line.trim().split(/\s+/);
    const pid = Number(pidText);
    const parent = Number(parentText);
    if (!Number.isInteger(pid) || !Number.isInteger(parent)) continue;
    const siblings = children.get(parent) ?? [];
    siblings.push(pid);
    children.set(parent, siblings);
  }

  const result = [];
  const visited = new Set();
  function visit(pid) {
    if (visited.has(pid)) return;
    visited.add(pid);
    for (const child of children.get(pid) ?? []) visit(child);
    result.push(pid);
  }
  visit(rootPid);
  return result;
}
