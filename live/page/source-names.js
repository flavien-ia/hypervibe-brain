// source-names.js: how a source and a judge are called on the page.
//
// WORDS, NOT THE NAME OF A FOLDER (2026-12-28). The settings showed a source
// under the name of its folder in the brain ("conversations-watch"), and every
// judge as "Its judge": a person could not tell what either was, nor which of
// two judges was which. The standard sources have their words in the
// dictionary; another one is called by its own name, made readable. The name
// in the brain stays in the tooltip: it is what one says to the AI.

import { t } from "./i18n.js";

/** A name a person can read, from the one of a source's folder. @param {string} name */
const readable = (name) => {
  const words = name.replace(/-watch$/, "").replace(/[-_]+/g, " ").trim() || name;
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** What a source collects ("Conversations over"). @param {string} name */
export const sourceTitle = (name) => t("sourceTitle", name) ?? t("judgeTitle", name) ?? readable(name);

/** A judge, by what it reads ("Judge of the conversations"). @param {string} name */
export const judgeTitle = (name) => t("judgeTitle", name) ?? t("judgeNamed", readable(name));
