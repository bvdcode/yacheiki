import { expect, test } from "vitest";
import i18n from "./index";
import { languages } from "./languagePreference";
import en from "./locales/en.json";
import ru from "./locales/ru.json";
import { randomAnimalName } from "./randomAnimalName";

test.each(languages)("animal names use the %s dictionary", (language) => {
  const { adjectives, animals } = { en, ru }[language].animalNames;
  for (const words of [adjectives, animals]) {
    expect(new Set(words).size).toBe(words.length);
    expect(words.every((word) => /^\p{L}+$/u.test(word))).toBe(true);
  }
  expect(adjectives.length * animals.length).toBeGreaterThanOrEqual(10000);

  const name = randomAnimalName(i18n.getFixedT(language));
  const [adjective, animal] = name.split(" ");
  expect(adjectives).toContain(adjective);
  expect(animals).toContain(animal);
});
