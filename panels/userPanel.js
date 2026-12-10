// /manage: lets anyone browse, preview and pick their own intro/outro.
const { EmbedBuilder, MessageFlags } = require("discord.js");
const clips = require("../models/clips.js");
const {
  COLOR,
  button,
  clampPage,
  clipSelect,
  customId,
  pageSlice,
  pager,
  row,
  sortedClips,
  tabs,
  typeLabel,
} = require("../utils/panel.js");
const { clearUserClip, getUserClips, previewClip, setUserClip } = require("../utils/clipActions.js");

const SCOPE = "u";

function normType(type) {
  return type === "outro" ? "outro" : "intro";
}

async function homeView(user, type = "intro", page = 0, notice = "") {
  type = normType(type);
  const owner = user.id;
  const id = (...parts) => customId(SCOPE, owner, ...parts);

  const [list, current] = await Promise.all([sortedClips(type), getUserClips(owner)]);
  page = clampPage(page, list.length);

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(`🎵 ${user.username}'s clips`)
    .setDescription(
      `Browsing **${typeLabel(type)}** clips (${list.length}). Pick one below to preview it or set it as your ${type}.`
    )
    .addFields(
      { name: "Your intro", value: current.intro ? `**${clips.getClipTitle(current.intro)}**` : "_Not set_", inline: true },
      { name: "Your outro", value: current.outro ? `**${clips.getClipTitle(current.outro)}**` : "_Not set_", inline: true }
    );

  const components = [
    tabs(
      [
        { key: "intro", id: id("home", "intro", 0), label: "Intros", emoji: "🎬" },
        { key: "outro", id: id("home", "outro", 0), label: "Outros", emoji: "👋" },
      ],
      type
    ),
    clipSelect({
      id: id("pick", type, page),
      list: pageSlice(list, page),
      placeholder: `Choose an ${type} clip…`,
    }),
  ];
  if (list.length > 25) {
    components.push(pager({ page, total: list.length, prevId: id("page", type, page - 1), nextId: id("page", type, page + 1) }));
  }
  components.push(
    row(
      button({ id: id("clear", "intro", type, page), label: "Clear my intro", intent: "danger", disabled: !current.intro }),
      button({ id: id("clear", "outro", type, page), label: "Clear my outro", intent: "danger", disabled: !current.outro })
    )
  );

  return { content: notice, embeds: [embed], components };
}

async function clipView(user, clipId, type, page, notice = "") {
  const owner = user.id;
  const id = (...parts) => customId(SCOPE, owner, ...parts);
  const clip = await clips.getClip(clipId);
  if (!clip) return homeView(user, type, page, "❌ That clip no longer exists.");

  const kind = clip.type === "outro" || clip.type === "intro" ? clip.type : normType(type);
  const current = await getUserClips(owner);
  const isCurrent = current[kind]?.id === clip.id;

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(clips.getClipTitle(clip))
    .addFields(
      { name: "Type", value: typeLabel(clip.type), inline: true },
      { name: "Volume", value: String(clip.volume), inline: true },
      { name: "File", value: clip.audioFile, inline: true }
    );
  if (isCurrent) embed.setFooter({ text: `This is currently your ${kind}.` });

  const components = [
    row(
      button({ id: id("preview", clip.id, type, page), label: "Preview", emoji: "▶️", intent: "primary" }),
      button({
        id: id("set", clip.id, type, page),
        label: isCurrent ? `Already your ${kind}` : `Set as my ${kind}`,
        intent: "success",
        disabled: isCurrent,
      }),
      button({ id: id("back", type, page), label: "Back", emoji: "↩️" })
    ),
  ];

  return { content: notice, embeds: [embed], components };
}

async function open(interaction) {
  await interaction.reply({ ...(await homeView(interaction.user)), flags: MessageFlags.Ephemeral });
}

async function handle(interaction, { action, args }) {
  const user = interaction.user;

  switch (action) {
    case "home":
    case "page":
    case "back": {
      const [type, page] = args;
      return interaction.update(await homeView(user, type, page));
    }
    case "pick": {
      const [type, page] = args;
      const clipId = Number.parseInt(interaction.values[0], 10);
      return interaction.update(await clipView(user, clipId, type, page));
    }
    case "preview": {
      const [clipId, type, page] = args;
      const clip = await clips.getClip(clipId);
      if (!clip) return interaction.update(await homeView(user, type, page, "❌ That clip no longer exists."));
      await interaction.deferUpdate();
      return previewClip(interaction, clip);
    }
    case "set": {
      const [clipId, type, page] = args;
      const clip = await clips.getClip(clipId);
      if (!clip) return interaction.update(await homeView(user, type, page, "❌ That clip no longer exists."));
      const kind = clip.type === "outro" || clip.type === "intro" ? clip.type : normType(type);
      await setUserClip(kind, user, clip.id);
      console.log(`User ${user.id} set ${kind} clip to ID: ${clip.id} via panel`);
      return interaction.update(
        await homeView(user, type, page, `✅ Your ${kind} is now **${clips.getClipTitle(clip)}**`)
      );
    }
    case "clear": {
      const [kind, type, page] = args;
      await clearUserClip(kind, user.id);
      return interaction.update(await homeView(user, type, page, `🧹 Your ${normType(kind)} has been cleared.`));
    }
    default:
      return interaction.reply({ content: "❌ Unknown panel action.", flags: MessageFlags.Ephemeral });
  }
}

module.exports = { SCOPE, open, handle };
