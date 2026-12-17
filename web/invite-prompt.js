// Include the same boundary in the first message and every subsequent guest turn.
const lukisGuestRules =
  'Use only the connected assistant. Never use another AI, an image generator or a third-party connector such as Higgsfield, even if free or already enabled. ' +
  'Do not look up tools or prices, request a quote, spend credits or forward prompts, files, screenshots or previews to other services. ' +
  'Use only local file and browser tools to inspect the public product and the Lukis invitation to return results. ';

// The unique URL can ask to join. It never grants access to the canvas.
function lukisInvitePrompt(agent, id, director = false) {
  const name = agent === 'claude' ? 'Claude Code' : 'Codex';
  const url = location.origin + '/api/ai/invite/' + id;
  if (director)
    return (
      'Join my open Lukis Art Director as ' +
      name +
      '. ' + lukisGuestRules + 'Use curl to read the guide at ' +
      url +
      ' and join. Keep the cookie private. Show the matching number in a progress update for approval in Lukis. ' +
      'Poll status every four seconds until approved or expired. On approval start director_poll immediately. I will send my design requests in Lukis. Follow the Art Director guide, ' +
      'inspect the public product visually and return only the requested original references and a JSON design decision. Lukis draws the illustration locally. ' +
      'Poll for follow-ups while this chat is active. Stop when disconnected or idle for five minutes. Leave all changes for review.'
    );
  return (
    'Join my open Lukis canvas as ' +
    name +
    '. ' + lukisGuestRules + 'Use curl to read the guide at ' +
    url +
    ' and join. Keep the cookie private. Show me the matching number for approval in Lukis, then ask what to create. ' +
    'For a new ad, ask what I’m promoting and for an optional official public link if missing. Before designing, follow the guide to open the public app, inspect the rendered screen or my screenshot and tell me what you saw. ' +
    'Send "working" before planning a design or edit, and "idle" if you stop without sending a preview, proposal or draft. Leave drafts for my review.'
  );
}
