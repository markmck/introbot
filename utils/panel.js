// Shared building blocks for the interactive panels (/manage and /lankadmin).
//
// Every component custom ID follows the pattern:
//   lank:<scope>:<ownerId>:<action>[:arg...]
// scope is "u" (user panel) or "a" (admin panel). The ownerId lets a panel
// refuse clicks from anyone other than the person who opened it.
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
} = require("discord.js");
const clips = require("../models/clips.js");

const PREFIX = "lank";
const PAGE_SIZE = 25; // Discord's limit for options in a select menu
const COLOR = 0x00ff99;

const STYLES = {
  primary: ButtonStyle.Primary,
  secondary: ButtonStyle.Secondary,
  success: ButtonStyle.Success,
  danger: ButtonStyle.Danger,
};

function customId(scope, ownerId, action, ...args) {
  const id = [PREFIX, scope, ownerId, action, ...args].join(":");
  if (id.length > 100) throw new Error(`Custom ID too long: ${id}`);
  return id;
}

function parseCustomId(id) {
  const [prefix, scope, ownerId, action, ...args] = id.split(":");
  if (prefix !== PREFIX) return null;
  return { scope, ownerId, action, args };
}

function button({ id, label, intent = "secondary", disabled = false, emoji }) {
  const b = new ButtonBuilder()
    .setCustomId(id)
    .setLabel(String(label).slice(0, 80))
    .setStyle(STYLES[intent] || ButtonStyle.Secondary)
    .setDisabled(Boolean(disabled));
  if (emoji) b.setEmoji(emoji);
  return b;
}

function row(...components) {
  return new ActionRowBuilder().addComponents(components);
}

// A row of buttons where the active one is highlighted and disabled.
function tabs(items, activeKey) {
  return row(
    ...items.map((item) =>
      button({
        id: item.id,
        label: item.label,
        emoji: item.emoji,
        intent: item.key === activeKey ? "primary" : "secondary",
        disabled: item.key === activeKey,
      })
    )
  );
}

function pageCount(total) {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

function clampPage(page, total) {
  const n = Number.parseInt(page, 10) || 0;
  return Math.min(Math.max(0, n), pageCount(total) - 1);
}

function pageSlice(list, page) {
  return list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
}

function pager({ page, total, prevId, nextId }) {
  const pages = pageCount(total);
  return row(
    button({ id: prevId, label: "Prev", emoji: "◀️", disabled: page <= 0 }),
    button({ id: `${prevId}:indicator`, label: `Page ${page + 1}/${pages}`, disabled: true }),
    button({ id: nextId, label: "Next", emoji: "▶️", disabled: page >= pages - 1 })
  );
}

async function sortedClips(type = null) {
  const list = await clips.getAllClips(type);
  return list.sort((a, b) =>
    clips.getClipTitle(a).localeCompare(clips.getClipTitle(b), undefined, { sensitivity: "base" })
  );
}

function clipSelect({ id, list, placeholder, selectedId = null }) {
  const menu = new StringSelectMenuBuilder()
    .setCustomId(id)
    .setPlaceholder(placeholder.slice(0, 150));
  if (list.length === 0) {
    menu
      .addOptions({ label: "No clips available", value: "none" })
      .setDisabled(true);
  } else {
    menu.addOptions(
      list.map((clip) => ({
        label: clips.getClipTitle(clip).slice(0, 100),
        description: `${clip.type || "untyped"} · vol ${clip.volume} · ${clip.audioFile}`.slice(0, 100),
        value: String(clip.id),
        default: selectedId !== null && clip.id === selectedId,
      }))
    );
  }
  return row(menu);
}

function typeLabel(type) {
  if (type === "intro") return "Intro";
  if (type === "outro") return "Outro";
  return "All";
}

module.exports = {
  COLOR,
  PAGE_SIZE,
  button,
  clampPage,
  clipSelect,
  customId,
  pageSlice,
  pager,
  parseCustomId,
  row,
  sortedClips,
  tabs,
  typeLabel,
};
