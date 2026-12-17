// File and History use the same tab model, key tips and mobile picker as Home.
export function adaptRibbon(source) {
  function edit(pattern, replacement = "") {
    if (!source.includes(pattern)) {
      throw new Error("Unexpected OpenCalc ribbon: " + pattern);
    }
    source = source.replaceAll(pattern, replacement);
  }
  function omit(start, end) {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from);
    if (from < 0 || to <= from) {
      throw new Error("Unexpected OpenCalc ribbon section: " + start);
    }
    source = source.slice(0, from) + source.slice(to);
  }

  omit("const LABELS_KEY =", "/// One shell");
  omit(
    '    const logo = header.querySelector(".brand-logo")',
    '    const search = h("div", "rb-search")',
  );
  edit(".rb-qat [data-keytip], ");
  edit("QAT_KEYTIPS, ");
  edit(
    "li.dataset.cmd = it.id;",
    `li.dataset.cmd = it.id;
        if (!it.menu && !it.popup && c.enabled) {
          b.disabled = li.disabled = !c.enabled();
        }`,
  );
  omit("  function buildBackstage()", "  function applyLabels(");
  omit("  function openBackstage()", "  function flatten(tab)");
  omit('    const file = h("button", "rb-file"', "    const tablist =");
  omit(
    '        const file = h("button", "rb-mchip"',
    "        for (const t of TABS)",
  );
  omit("    backstage = buildBackstage();", "    host.classList.add(");
  omit("    backstage?.remove();", "    el?.remove();");
  omit('      if (ref === "file")', '      if (ref.startsWith("tab:"))');
  omit('        if (k === "F")', "        if (!tab ||");
  edit("  let backstage = null;");
  edit("        closeBackstage();");
  edit("strip.append(file, tablist)", "strip.append(tablist)");
  edit("nodes = [file, ...tablist", "nodes = [...tablist");
  edit("TABS[0].id", '"home"');
  edit("    store.set(LABELS_KEY, v);");
  edit(
    "applyLabels(store.get(LABELS_KEY, LABELS_DEFAULT))",
    "el.setLabels = applyLabels",
  );
  return source;
}
