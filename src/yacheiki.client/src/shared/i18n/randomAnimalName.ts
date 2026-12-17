import type { TFunction } from "i18next";
import type en from "./locales/en.json";

function pick(words: string[]) {
  return words[Math.floor(Math.random() * words.length)];
}

export function randomAnimalName(t: TFunction) {
  const { adjectives, animals } = t<
    "animalNames",
    { returnObjects: true },
    typeof en.animalNames
  >("animalNames", { returnObjects: true });
  return `${pick(adjectives)} ${pick(animals)}`;
}
