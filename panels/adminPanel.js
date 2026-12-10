// /lankadmin: manage clips and other users' intros/outros from one panel.
const {
  EmbedBuilder,
  FileUploadBuilder,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
} = require("discord.js");
const clips = require("../models/clips.js");
const entrance = require("../models/entrance.js");
const leave = require("../models/leave.js");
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
const {
  ClipError,
  addClipFromAttachment,
  clearUserClip,
  clipUsage,
  getUserClips,
  previewClip,
  setUserClip,
} = require("../utils/clipActions.js");

const SCOPE = "a";
const FILTERS = ["all", "intro", "outro"];

function normFilter(filter) {
  return FILTERS.includes(filter) ? filter : "all";
}

function normKind(kind) {
  return kind === "outro" ? "outro" : "intro";
}

function ids(owner) {
  return (...parts) => customId(SCOPE, owner, ...parts);
}

function sectionTabs(id, active) {
  const sections = tabs(
    [
      { key: "clips", id: id("sec", "clips"), label: "Clips", emoji: "🎵" },
      { key: "users", id: id("sec", "users"), label: "Users", emoji: "👥" },
    ],
    active
  );
  sections.addComponents(button({ id: id("add"), label: "Add clip", emoji: "➕", intent: "success" }));
  return sections;
}

// ---------- Clips ----------

async function clipsView(owner, filter = "all", page = 0, notice = "") {
  filter = normFilter(filter);
  const id = ids(owner);
  const list = await sortedClips(filter === "all" ? null : filter);
  page = clampPage(page, list.length);

  const all = await clips.getAllClips();
  const counts = {
    intro: all.filter((c) => c.type === "intro").length,
    outro: all.filter((c) => c.type === "outro").length,
  };

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle("🎛 LankBot Admin · Clips")
    .setDescription(
      `**${all.length}** clips total · ${counts.intro} intros · ${counts.outro} outros\n` +
        `Showing **${typeLabel(filter)}** (${list.length}). Pick a clip to edit, preview or remove it.`
    );

  const components = [
    sectionTabs(id, "clips"),
    tabs(
      FILTERS.map((f) => ({ key: f, id: id("clips", f, 0), label: typeLabel(f) })),
      filter
    ),
    clipSelect({ id: id("cpick", filter, page), list: pageSlice(list, page), placeholder: "Choose a clip to manage…" }),
  ];
  if (list.length > 25) {
    components.push(pager({ page, total: list.length, prevId: id("cpage", filter, page - 1), nextId: id("cpage", filter, page + 1) }));
  }
  return { content: notice, embeds: [embed], components };
}

async function clipView(owner, clipId, filter, page, notice = "") {
  const id = ids(owner);
  const clip = await clips.getClip(clipId);
  if (!clip) return clipsView(owner, filter, page, "❌ That clip no longer exists.");
  const usage = await clipUsage(clip.id);

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(`🎛 ${clips.getClipTitle(clip)}`)
    .addFields(
      { name: "ID", value: String(clip.id), inline: true },
      { name: "Type", value: typeLabel(clip.type), inline: true },
      { name: "Volume", value: String(clip.volume), inline: true },
      { name: "File", value: clip.audioFile, inline: true },
      { name: "In use", value: `${usage.intros} intro(s) · ${usage.outros} outro(s)`, inline: true },
      { name: "Description", value: clip.description || "_No description_", inline: false }
    );

  const components = [
    row(
      button({ id: id("edit", clip.id, filter, page), label: "Edit", emoji: "✏️", intent: "primary" }),
      button({ id: id("prev", clip.id, filter, page), label: "Preview", emoji: "▶️" }),
      button({ id: id("rm", clip.id, filter, page), label: "Remove", emoji: "🗑️", intent: "danger" }),
      button({ id: id("clips", filter, page), label: "Back", emoji: "↩️" })
    ),
  ];
  return { content: notice, embeds: [embed], components };
}

async function confirmRemoveView(owner, clipId, filter, page) {
  const id = ids(owner);
  const clip = await clips.getClip(clipId);
  if (!clip) return clipsView(owner, filter, page, "❌ That clip no longer exists.");
  const usage = await clipUsage(clip.id);
  const inUse = usage.intros + usage.outros;

  const embed = new EmbedBuilder()
    .setColor(0xc94c4c)
    .setTitle(`Remove ${clips.getClipTitle(clip)}?`)
    .setDescription(
      `This deletes \`${clip.audioFile}\` from disk and can't be undone.` +
        (inUse ? `\n⚠️ It's currently set for **${usage.intros}** intro(s) and **${usage.outros}** outro(s).` : "")
    );

  return {
    content: "",
    embeds: [embed],
    components: [
      row(
        button({ id: id("rmok", clip.id, filter, page), label: "Yes, remove it", intent: "danger" }),
        button({ id: id("cview", clip.id, filter, page), label: "Cancel" })
      ),
    ],
  };
}

function typeSelect(customIdValue, current) {
  return new StringSelectMenuBuilder()
    .setCustomId(customIdValue)
    .setRequired(true)
    .addOptions(
      { label: "Intro", value: "intro", default: current !== "outro" },
      { label: "Outro", value: "outro", default: current === "outro" }
    );
}

function editModal(owner, clip, filter, page) {
  return new ModalBuilder()
    .setCustomId(ids(owner)("editsub", clip.id, filter, page))
    .setTitle(`Edit clip #${clip.id}`.slice(0, 45))
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Description")
        .setDescription("Shown as the clip's name. Leave blank to use the file name.")
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId("description")
            .setStyle(TextInputStyle.Short)
            .setMaxLength(250)
            .setRequired(false)
            .setValue(clip.description || "")
        ),
      new LabelBuilder()
        .setLabel("Volume")
        .setDescription("0.0 to 1.0")
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId("volume")
            .setStyle(TextInputStyle.Short)
            .setMaxLength(5)
            .setRequired(true)
            .setValue(String(clip.volume))
        ),
      new LabelBuilder().setLabel("Type").setStringSelectMenuComponent(typeSelect("type", clip.type))
    );
}

function addModal(owner) {
  return new ModalBuilder()
    .setCustomId(ids(owner)("addsub"))
    .setTitle("Add a clip")
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Audio file")
        .setDescription("mp3 or wav, up to 5MB")
        .setFileUploadComponent(
          new FileUploadBuilder().setCustomId("file").setMinValues(1).setMaxValues(1).setRequired(true)
        ),
      new LabelBuilder().setLabel("Type").setStringSelectMenuComponent(typeSelect("type", "intro")),
      new LabelBuilder()
        .setLabel("Volume")
        .setDescription("0.1 to 1.0 (defaults to 0.8)")
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId("volume")
            .setStyle(TextInputStyle.Short)
            .setMaxLength(5)
            .setRequired(false)
            .setPlaceholder("0.8")
        ),
      new LabelBuilder()
        .setLabel("Description")
        .setDescription("Shown as the clip's name")
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId("description")
            .setStyle(TextInputStyle.Short)
            .setMaxLength(250)
            .setRequired(false)
        )
    );
}

function parseVolume(raw, { min, fallback }) {
  const text = String(raw ?? "").trim();
  if (text === "" && fallback !== undefined) return fallback;
  const value = Number(text);
  if (!Number.isFinite(value) || value < min || value > 1) return null;
  return Math.round(value * 100) / 100;
}

// ---------- Users ----------

async function usersView(owner, notice = "") {
  const id = ids(owner);
  const [intros, outros, allClips] = await Promise.all([entrance.getAll(), leave.getAll(), clips.getAllClips()]);
  const byId = new Map(allClips.map((c) => [c.id, c]));
  const title = (clipId) => {
    const clip = byId.get(Number(clipId));
    return clip ? clips.getClipTitle(clip) : "_missing clip_";
  };

  const users = new Map();
  for (const e of intros) users.set(e.userId, { intro: e.audioFileId });
  for (const e of outros) users.set(e.userId, { ...users.get(e.userId), outro: e.audioFileId });

  const lines = [...users.entries()].map(
    ([userId, u]) =>
      `<@${userId}> — 🎬 ${u.intro ? title(u.intro) : "—"} · 👋 ${u.outro ? title(u.outro) : "—"}`
  );
  let description = lines.length ? "" : "_No one has set an intro or outro yet._";
  for (const [i, line] of lines.entries()) {
    if (description.length + line.length + 40 > 4000) {
      description += `…and ${lines.length - i} more`;
      break;
    }
    description += `${line}\n`;
  }

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(`🎛 LankBot Admin · Users (${users.size})`)
    .setDescription(description)
    .setFooter({ text: "Pick a user below to change their intro or outro." });

  const picker = new UserSelectMenuBuilder().setCustomId(id("upick")).setPlaceholder("Choose a user…");
  return { content: notice, embeds: [embed], components: [sectionTabs(id, "users"), row(picker)] };
}

async function userView(interaction, owner, targetId, notice = "") {
  const id = ids(owner);
  const target = await interaction.client.users.fetch(targetId).catch(() => null);
  if (!target) return usersView(owner, "❌ Couldn't find that user.");
  const current = await getUserClips(target.id);

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(`🎛 ${target.username}'s clips`)
    .setThumbnail(target.displayAvatarURL())
    .addFields(
      { name: "Intro", value: current.intro ? `**${clips.getClipTitle(current.intro)}**` : "_Not set_", inline: true },
      { name: "Outro", value: current.outro ? `**${clips.getClipTitle(current.outro)}**` : "_Not set_", inline: true }
    );

  return {
    content: notice,
    embeds: [embed],
    components: [
      row(
        button({ id: id("uset", target.id, "intro", 0), label: "Set intro", emoji: "🎬", intent: "primary" }),
        button({ id: id("uset", target.id, "outro", 0), label: "Set outro", emoji: "👋", intent: "primary" }),
        button({ id: id("uclr", target.id, "intro"), label: "Clear intro", intent: "danger", disabled: !current.intro }),
        button({ id: id("uclr", target.id, "outro"), label: "Clear outro", intent: "danger", disabled: !current.outro }),
        button({ id: id("sec", "users"), label: "Back", emoji: "↩️" })
      ),
    ],
  };
}

async function userClipPickView(interaction, owner, targetId, kind, page) {
  kind = normKind(kind);
  const id = ids(owner);
  const target = await interaction.client.users.fetch(targetId).catch(() => null);
  if (!target) return usersView(owner, "❌ Couldn't find that user.");

  const list = await sortedClips(kind);
  page = clampPage(page, list.length);
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(`🎛 Set ${target.username}'s ${kind}`)
    .setDescription(`Pick one of the ${list.length} ${kind} clips.`);

  const components = [
    clipSelect({ id: id("uclip", target.id, kind, page), list: pageSlice(list, page), placeholder: `Choose an ${kind} clip…` }),
  ];
  if (list.length > 25) {
    components.push(pager({ page, total: list.length, prevId: id("uset", target.id, kind, page - 1), nextId: id("uset", target.id, kind, page + 1) }));
  }
  components.push(row(button({ id: id("user", target.id), label: "Back", emoji: "↩️" })));
  return { content: "", embeds: [embed], components };
}

// ---------- Entry points ----------

function isAdmin(interaction) {
  return Boolean(interaction.memberPermissions?.has(PermissionFlagsBits.Administrator));
}

async function open(interaction) {
  await interaction.reply({ ...(await clipsView(interaction.user.id)), flags: MessageFlags.Ephemeral });
}

async function handle(interaction, { ownerId: owner, action, args }) {
  if (!isAdmin(interaction)) {
    return interaction.reply({ content: "❌ You need Administrator to use this panel.", flags: MessageFlags.Ephemeral });
  }

  switch (action) {
    case "sec":
      return interaction.update(args[0] === "users" ? await usersView(owner) : await clipsView(owner));

    case "clips":
    case "cpage":
      return interaction.update(await clipsView(owner, args[0], args[1]));

    case "cpick": {
      const [filter, page] = args;
      return interaction.update(await clipView(owner, interaction.values[0], filter, page));
    }

    case "cview": {
      const [clipId, filter, page] = args;
      return interaction.update(await clipView(owner, clipId, filter, page));
    }

    case "prev": {
      const [clipId, filter, page] = args;
      const clip = await clips.getClip(clipId);
      if (!clip) return interaction.update(await clipsView(owner, filter, page, "❌ That clip no longer exists."));
      await interaction.deferUpdate();
      return previewClip(interaction, clip);
    }

    case "rm": {
      const [clipId, filter, page] = args;
      return interaction.update(await confirmRemoveView(owner, clipId, filter, page));
    }

    case "rmok": {
      const [clipId, filter, page] = args;
      const removed = await clips.removeClip(clipId);
      console.log(`Removed clip ${clipId} via admin panel`);
      const notice = removed ? `🗑️ Removed **${clips.getClipTitle(removed)}**.` : "❌ That clip no longer exists.";
      return interaction.update(await clipsView(owner, filter, page, notice));
    }

    case "edit": {
      const [clipId, filter, page] = args;
      const clip = await clips.getClip(clipId);
      if (!clip) return interaction.update(await clipsView(owner, filter, page, "❌ That clip no longer exists."));
      return interaction.showModal(editModal(owner, clip, filter, page));
    }

    case "editsub": {
      const [clipId, filter, page] = args;
      const clip = await clips.getClip(clipId);
      if (!clip) return interaction.update(await clipsView(owner, filter, page, "❌ That clip no longer exists."));
      const volume = parseVolume(interaction.fields.getTextInputValue("volume"), { min: 0 });
      if (volume === null) {
        return interaction.update(await clipView(owner, clip.id, filter, page, "❌ Volume must be a number from 0.0 to 1.0."));
      }
      const description = interaction.fields.getTextInputValue("description").trim();
      const [type] = interaction.fields.getStringSelectValues("type");
      await clips.setClipVolume(clip.id, volume);
      await clips.setClipDescription(clip.id, description);
      await clips.setClipType(clip.id, normKind(type));
      console.log(`Edited clip ${clip.id} via admin panel`);
      return interaction.update(await clipView(owner, clip.id, filter, page, "✅ Clip updated."));
    }

    case "add":
      return interaction.showModal(addModal(owner));

    case "addsub": {
      const attachment = interaction.fields.getUploadedFiles("file", true).first();
      const [type] = interaction.fields.getStringSelectValues("type");
      const volume = parseVolume(interaction.fields.getTextInputValue("volume"), { min: 0.1, fallback: 0.8 });
      const description = interaction.fields.getTextInputValue("description").trim();
      if (volume === null) {
        return interaction.update(await clipsView(owner, "all", 0, "❌ Volume must be a number from 0.1 to 1.0."));
      }

      // Downloading can take longer than Discord's 3s response window.
      await interaction.deferUpdate();
      try {
        const { clip, filePath } = await addClipFromAttachment(attachment, { type: normKind(type), volume, description });
        await interaction.editReply(await clipView(owner, clip.id, "all", 0, `✅ Added **${clips.getClipTitle(clip)}**.`));
        await interaction.channel
          ?.send({
            content: ` **${clips.getClipTitle(clip)}** was added!`,
            files: [{ attachment: filePath, name: clip.audioFile }],
          })
          .catch((err) => console.error("Couldn't announce new clip:", err));
      } catch (error) {
        if (!(error instanceof ClipError)) console.error("Error adding clip:", error);
        await interaction.editReply(await clipsView(owner, "all", 0, `❌ ${error.message}`));
      }
      return;
    }

    case "upick":
      return interaction.update(await userView(interaction, owner, interaction.values[0]));

    case "user":
      return interaction.update(await userView(interaction, owner, args[0]));

    case "uset": {
      const [targetId, kind, page] = args;
      return interaction.update(await userClipPickView(interaction, owner, targetId, kind, page));
    }

    case "uclip": {
      const [targetId, kind] = args;
      const clip = await clips.getClip(interaction.values[0]);
      const target = await interaction.client.users.fetch(targetId).catch(() => null);
      if (!clip || !target) return interaction.update(await usersView(owner, "❌ That clip or user no longer exists."));
      await setUserClip(normKind(kind), target, clip.id);
      console.log(`Admin ${owner} set ${kind} for ${target.id} to clip ${clip.id} via panel`);
      return interaction.update(
        await userView(interaction, owner, target.id, `✅ Set ${normKind(kind)} to **${clips.getClipTitle(clip)}**.`)
      );
    }

    case "uclr": {
      const [targetId, kind] = args;
      await clearUserClip(normKind(kind), targetId);
      return interaction.update(await userView(interaction, owner, targetId, `🧹 Cleared ${normKind(kind)}.`));
    }

    default:
      return interaction.reply({ content: "❌ Unknown panel action.", flags: MessageFlags.Ephemeral });
  }
}

module.exports = { SCOPE, open, handle };
