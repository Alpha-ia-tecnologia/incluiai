export function firstName(name: string): string {
  return name.replace(/\([^)]*\)/g, " ").split(/\s+/).find((part) => part.length > 1 && !part.includes(".")) ?? name;
}

/** Iniciais para o avatar: até duas, sem títulos ("Dra.") nem o que está entre parênteses. */
export function initialsOf(name: string): string {
  const parts = name.replace(/\([^)]*\)/g, " ").split(/\s+/).filter((part) => /^\p{L}/u.test(part) && !part.includes("."));
  return parts.slice(0, 2).map((part) => part[0].toLocaleUpperCase("pt-BR")).join("") || name.slice(0, 1).toLocaleUpperCase("pt-BR");
}

/** Um matiz estável (0–359) a partir de um texto, para a cor do avatar de quem não tem uma guardada. */
export function hueOf(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.codePointAt(0)!) % 360;
  return hash;
}

export const decimal = (value: number, { fixed = false }: { fixed?: boolean } = {}) => value.toLocaleString("pt-BR", { minimumFractionDigits: fixed ? 1 : 0, maximumFractionDigits: 1 });

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function splitItems(value: string | null | undefined, separator: "," | ";" = ";"): string[] {
  const pattern = separator === "," ? /[,;\n]/ : /[;\n]/;
  return (value ?? "").split(pattern).map((item) => item.trim()).filter(Boolean);
}

export const joinItems = (items: readonly string[], separator: "," | ";" = ";") => items.join(separator === "," ? ", " : "; ");

export function readList(value: string | null | undefined): string[] {
  const parsed = parseJson<unknown>(value, []);
  return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
}

export const writeList = (items: readonly string[]) => JSON.stringify(items);
