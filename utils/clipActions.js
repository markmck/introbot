// Clip operations shared by the slash commands and the panels.
const path = require("path");
const fs = require("fs").promises;
const { MessageFlags } = require("discord.js");
const clips = require("../models/clips.js");
const entrance = require("../models/entrance.js");
const leave = require("../models/leave.js");
const nfsSync = require("./nfsSync");
const { playAudio } = require("./audioPlayer");

const AUDIO_DIR = path.join(__dirname, "..", "audio");
const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const VALID_EXTENSIONS = [".mp3", ".wav"];

class ClipError extends Error {}

function audioPath(clip) {
  return path.join(AUDIO_DIR, clip.audioFile);
}

/**
 * Download a Discord attachment into audio/ and register it as a clip.
 * Throws ClipError with a user-facing message on validation failures.
 */
async function addClipFromAttachment(attachment, { type, volume = 0.8, description = "" }) {
  if (attachment.size > MAX_SIZE_BYTES) {
    throw new ClipError(
      `File too large. Maximum size is 5MB, yours is ${(attachment.size / 1024 / 1024).toFixed(2)}MB.`
    );
  }

  const fileName = path.basename(attachment.name);
  const ext = path.extname(fileName).toLowerCase();
  if (!VALID_EXTENSIONS.includes(ext)) {
    throw new ClipError(`Invalid file type. Please upload one of: ${VALID_EXTENSIONS.join(", ")}`);
  }

  const existing = (await clips.getAllClips()).find((c) => c.audioFile === fileName);
  if (existing) {
    throw new ClipError(
      `A clip already uses the file name \`${fileName}\` (**${clips.getClipTitle(existing)}**). Rename the file and try again.`
    );
  }

  const response = await fetch(attachment.url);
  if (!response.ok) {
    throw new ClipError(`Couldn't download the file from Discord (HTTP ${response.status}).`);
  }
  const data = Buffer.from(await response.arrayBuffer());

  await fs.mkdir(AUDIO_DIR, { recursive: true });
  const filePath = path.join(AUDIO_DIR, fileName);
  await fs.writeFile(filePath, data);
  await nfsSync.syncAudioFile(fileName);

  const clip = await clips.insertClip(fileName, volume, description, type);
  return { clip, filePath };
}

/** Set (or replace) a user's intro/outro. */
async function setUserClip(kind, user, clipId) {
  const model = kind === "outro" ? leave : entrance;
  const existing = await model.getById(user.id);
  if (existing) {
    await model.update(user.id, clipId);
  } else {
    await model.insert(user.id, clipId, user.username);
  }
}

async function clearUserClip(kind, userId) {
  const model = kind === "outro" ? leave : entrance;
  return model.deleteById(userId);
}

async function getUserClips(userId) {
  const [intro, outro] = await Promise.all([entrance.getById(userId), leave.getById(userId)]);
  return {
    intro: intro ? await clips.getClip(intro.audioFileId) : null,
    outro: outro ? await clips.getClip(outro.audioFileId) : null,
  };
}

/** How many users have this clip set as their intro/outro. */
async function clipUsage(clipId) {
  const [intros, outros] = await Promise.all([entrance.getAll(), leave.getAll()]);
  const matches = (e) => Number(e.audioFileId) === Number(clipId);
  return { intros: intros.filter(matches).length, outros: outros.filter(matches).length };
}

/**
 * Preview a clip for whoever clicked: play it in their voice channel if they
 * are in one, otherwise send the file privately. Must be called after the
 * interaction has been acknowledged (deferUpdate/deferReply).
 */
async function previewClip(interaction, clip) {
  const voiceChannel = interaction.member?.voice?.channel;
  const title = clips.getClipTitle(clip);

  if (!voiceChannel) {
    await interaction.followUp({
      content: `Preview **${title}** (join a voice channel to hear it played there):`,
      files: [{ attachment: audioPath(clip), name: clip.audioFile }],
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await interaction.followUp({
    content: `🔊 Playing preview in <#${voiceChannel.id}>: **${title}**`,
    flags: MessageFlags.Ephemeral,
  });
  // Playback can take up to 30s; don't hold the interaction handler for it.
  playAudio(voiceChannel, audioPath(clip), clip.volume).catch((err) =>
    console.error("Error previewing clip:", err)
  );
}

module.exports = {
  ClipError,
  addClipFromAttachment,
  audioPath,
  clearUserClip,
  clipUsage,
  getUserClips,
  previewClip,
  setUserClip,
};
