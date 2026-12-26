import type { TFunction } from "i18next";
import type en from "./locales/en.json";

export function randomAnimalName(t: TFunction, seed?: string) {
  const { adjectives, animals } = t<
    "animalNames",
    { returnObjects: true },
    typeof en.animalNames
  >("animalNames", { returnObjects: true });
  const number =
    seed === undefined
      ? Math.floor(Math.random() * Number.MAX_SAFE_INTEGER)
      : hash(seed);
  return `${adjectives[number % adjectives.length]} ${animals[Math.floor(number / adjectives.length) % animals.length]}`;
}

function hash(value: string) {
  let result = 0;
  for (const character of value) {
    result = (result * 31 + character.codePointAt(0)!) >>> 0;
  }
  return result;
}
