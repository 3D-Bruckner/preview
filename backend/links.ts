// Where a customer's page is. A link is 32 random characters, at /k/<token>, or a name the operator chose (3 to 31 characters, so never
// mistaken for a token), at /<name>: proxy.ts shows /k/<name>'s pages there. Files stay at /k/<link>/files.

/** The first parts of the app's own addresses, which no customer's name may take (links.test.ts checks them against app/). */
export const RESERVED = ["api", "brand", "consent", "customers", "de", "en", "health", "icons", "k", "mcp", "models", "settings", "signin"];

/** Whether it can be a customer's own address: lower-case letters, digits and single hyphens between them, and not the app's. */
export const isLinkName = (s: string): boolean => s.length >= 3 && s.length <= 31 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && !RESERVED.includes(s);

/** The path of a customer's page by their link. */
export const customerPath = (link: string): string => (isLinkName(link) ? `/${link}` : `/k/${link}`);
