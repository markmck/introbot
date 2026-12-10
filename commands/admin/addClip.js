// commands/admin/addclip.js
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require("discord.js");
const clipsList = require("../../models/clips");
const { addClipFromAttachment, ClipError } = require("../../utils/clipActions");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("addclip")
    .setDescription("Add a new audio clip")
    .addAttachmentOption((option) =>
      option
        .setName("file")
        .setDescription("Audio file to add (mp3, wav, ogg)")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("type")
        .setDescription("Type of the audio clip (intro or outro)")
        .setRequired(true)
        .addChoices(
          { name: "Intro", value: "intro" },
          { name: "Outro", value: "outro" }
        )
    )
    .addNumberOption((option) =>
      option
        .setName("volume")
        .setDescription("Volume level (0.1 to 1.0)")
        .setMinValue(0.1)
        .setMaxValue(1.0)
        .setRequired(false)
    )
    .addStringOption((option) =>
      option
        .setName("description")
        .setDescription("Description of the audio clip")
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const attachment = interaction.options.getAttachment("file");
    const volume = interaction.options.getNumber("volume") || 0.8;
    const type = interaction.options.getString("type");
    const description = interaction.options.getString("description") || "";

    try {
      const { clip: newClip, filePath } = await addClipFromAttachment(attachment, {
        type,
        volume,
        description,
      });

      await interaction.editReply({
        content: `✅ Clip added successfully!\n**ID:** ${newClip.id}\n**File:** ${newClip.audioFile}\n**Volume:** ${newClip.volume}\n**Description:** ${newClip.description}`,
      });

      await interaction.channel.send({
        content: ` **${clipsList.getClipTitle(newClip)}** was added!`,
        files: [{ attachment: filePath, name: newClip.audioFile }],
      });
    } catch (error) {
      if (!(error instanceof ClipError)) console.error("Error adding clip:", error);
      await interaction.editReply({
        content: `❌ ${error instanceof ClipError ? "" : "Error adding clip: "}${error.message}`,
      });
    }
  },
};
