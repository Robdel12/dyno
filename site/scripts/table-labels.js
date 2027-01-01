// Keep the column name beside each value when narrow screens stack table rows.
export let tableLabels = {
  name: 'dyno-table-labels',
  element: [{
    filter: ['table'],
    visit(table, context) {
      let children = (node, tag) => node.children.filter(child => child.tagName === tag);
      let [head] = children(table, 'thead');
      let [body] = children(table, 'tbody');
      if (!head || !body) return;
      let [header] = children(head, 'tr');
      if (!header) return;
      let labels = children(header, 'th').map(cell => cell.children[0]?.value);
      if (!labels.every(Boolean)) return;
      for (let row of children(body, 'tr')) {
        children(row, 'td').forEach((cell, index) => context.setProperty(cell, 'data-label', labels[index]));
      }
    },
  }],
};
