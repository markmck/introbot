const { Events, MessageFlags } = require("discord.js");
const { isPanelInteraction, routePanelInteraction } = require("../panels/router.js");

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    // Handle autocomplete interactions
    if (interaction.isAutocomplete()) {
      const command = interaction.client.commands.get(interaction.commandName);

      if (!command || !command.autocomplete) {
        console.error(`No autocomplete handler for ${interaction.commandName}`);
        return;
      }

      try {
        await command.autocomplete(interaction);
      } catch (error) {
        console.error(
          `Error in autocomplete for ${interaction.commandName}:`,
          error
        );
      }
      return;
    }

    // Handle panel buttons, select menus and modals (/manage, /lankadmin)
    if (isPanelInteraction(interaction)) {
      try {
        await routePanelInteraction(interaction);
      } catch (error) {
        console.error(`Error handling panel interaction ${interaction.customId}:`, error);
        const reply = { content: "There was an error while updating this panel!", flags: MessageFlags.Ephemeral };
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(reply).catch(() => {});
        } else {
          await interaction.reply(reply).catch(() => {});
        }
      }
      return;
    }

    // Handle chat input commands (slash commands)
    if (!interaction.isChatInputCommand()) return;

    const command = interaction.client.commands.get(interaction.commandName);

    if (!command) {
      console.error(
        `No command matching ${interaction.commandName} was found.`
      );
      return;
    }

    try {
      await command.execute(interaction);
    } catch (error) {
      console.error(`Error executing ${interaction.commandName}:`);
      console.error(error);

      const errorMessage = "There was an error while executing this command!";

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({
          content: errorMessage,
          flags: MessageFlags.Ephemeral,
        });
      } else {
        await interaction.reply({
          content: errorMessage,
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  },
};
