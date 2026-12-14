/** These fictional strings are bundled locally. They contain no real user data. */
export const EXAMPLE_FILES: { name: string; text: string }[] = [
  {
    name: 'fictional-project.md',
    text: `# Lantern Library

This is a fictional community-library website used to demonstrate a handoff.

## Overview

Help volunteers publish a searchable catalogue of donated books.
Keep the first prototype in the browser with a small fictional dataset.

## Decision

Use a static site and defer account creation until a later review.
No external service or paid API is needed for the prototype.

## Next task

Prepare a keyboard-accessible catalogue search and review its empty state.
`,
  },
  {
    name: 'fictional-preferences.txt',
    text: `Fictional project preferences

Write short explanations for volunteer maintainers.
Use readable labels and keep keyboard focus visible.
Show dates with explicit month names in the English interface.
中文示例偏好：保留来源说明，清楚标注待办事项。

Reference
The fictional launch review is planned for 15 March 2030.
`,
  },
  {
    name: 'fictional-claude-conversation.json',
    text: JSON.stringify({
      uuid: 'fictional-lantern-conversation',
      name: 'Fictional catalogue handoff',
      chat_messages: [
        {
          uuid: 'fictional-message-user-1',
          sender: 'human',
          text: 'For this fictional demo, keep the catalogue local. A deliberately invalid credential assignment is api_key="FICTIONAL_DEMO_NOT_A_REAL_CREDENTIAL". Mask it before export.',
        },
        {
          uuid: 'fictional-message-assistant-1',
          sender: 'assistant',
          text: 'Fictional assistant reference. The next step is to test keyboard navigation and document the search empty state. This is a suggested task awaiting review.',
        },
      ],
    }, null, 2),
  },
]
