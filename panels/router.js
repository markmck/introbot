// Routes button / select menu / modal interactions from the panels.
const { MessageFlags } = require("discord.js");
const { parseCustomId } = require("../utils/panel.js");
const userPanel = require("./userPanel.js");
const adminPanel = require("./adminPanel.js");

const PANELS = {
  [userPanel.SCOPE]: userPanel,
  [adminPanel.SCOPE]: adminPanel,
};

function isPanelInteraction(interaction) {
  return (
    (interaction.isButton() ||
      interaction.isStringSelectMenu() ||
      interaction.isUserSelectMenu() ||
      interaction.isModalSubmit()) &&
    interaction.customId.startsWith("lank:")
  );
}

async function routePanelInteraction(interaction) {
  const parsed = parseCustomId(interaction.customId);
  const panel = parsed && PANELS[parsed.scope];
  if (!panel) return;

  if (parsed.ownerId !== interaction.user.id) {
    await interaction.reply({
      content: "This panel belongs to someone else. Open your own with /manage.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  await panel.handle(interaction, parsed);
}

module.exports = { isPanelInteraction, routePanelInteraction };
