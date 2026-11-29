// Filling a message template. The frontend fills its default wording with it too.

/** `{name}` and `{link}` filled in, in one pass: a name that contains a placeholder stays as it is. */
export const fillMessage = (template: string, values: { name: string; link: string }): string =>
  template.replace(/\{(name|link)\}/g, (_, key: "name" | "link") => values[key]);
