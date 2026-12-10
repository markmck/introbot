const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const adminPanel = require("../../panels/adminPanel.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("lankadmin")
    .setDescription("Open the admin panel: manage clips and users' intros/outros.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    await adminPanel.open(interaction);
  },
};
