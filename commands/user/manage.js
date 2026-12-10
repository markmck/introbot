const { SlashCommandBuilder } = require("discord.js");
const userPanel = require("../../panels/userPanel.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("manage")
    .setDescription("Open your clip panel: browse, preview and set your intro/outro."),

  async execute(interaction) {
    await userPanel.open(interaction);
  },
};
