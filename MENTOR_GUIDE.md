# MentorLink classroom activity

## Run a two-person session

With Node.js 24 installed, run `node server.js` in the project folder. Open [MentorLink](http://127.0.0.1:3000/) and keep the server running during the activity.

### Classroom demonstration

1. Select **Log in as student → Communication → Teamwork → Find my mentor**. Enter a nickname and select **Choose Arjun**. This sends a request to Arjun Das.
2. Open **Mentor portal** in the same browser. On **Who are you?**, select **Arjun Das** with the **1 new** badge. For a second device, use **Invite a classmate** in the student view and share the private mentor link with your partner.
3. Accept the request and open chat in both tabs. Agree on a teamwork exercise, then save a goal and log the advice in the student view.

In an accepted chat, a mentor can select **Attach document**, choose a PDF, DOC, DOCX or TXT file up to 3 MB, add an optional message and press **Send**. The student can download the document from its chat bubble while the connection is active.

### Registered volunteers

1. Select **Log in as mentor → Register as a mentor**. Enter a display name, select **Communication → Teamwork**, describe what you can help with and choose **Join as a mentor**. Returning volunteers select their name in the browser they registered with.
2. In the original tab, select **Log in as student → Communication → Teamwork → Find my mentor**. With an existing Teamwork plan, choose **Connect with a mentor** on My progress.
3. Select **Request session** on the volunteer’s card. Enter a display name and a question, then choose **Send request**. You can set a goal while waiting.
4. In the mentor tab, accept the request. Both people can now use **Open chat**. Agree on a practice activity and a date to review it.
5. In the student tab, save your goal, then use **Log a session** to record the advice and next action. Use **Review last action** when you follow up.

For two devices on the same trusted network, start the server with `node server.js --lan` and use the same printed network address on both devices. Access keys, goals and session notes are tied to each browser and address. The server stores volunteer profiles, requests and messages in `.mentorlink/mentorlink.sqlite`. Use classroom nicknames and keep personal information out of chat. A mentor can pause new requests and edit their profile once all requests and chats are closed.

## Before the session

Invite 10–15 students to answer two questions anonymously. Ask permission to include their answers in the class project. Participants can skip questions or stop at any time.

1. Which topic would you most like guidance on? Choose study habits, career choices, communication, confidence or wellbeing.
2. What makes it hard to follow up on advice? Choose time, unclear next steps, forgetting, lack of support or another reason.

Count answers per option. Use the most common topic for a fictional example. Keep personal stories and identifying information out of the notes.

## Fifteen-minute facilitator guide

**Minutes 0–3.** Explain how a mentor helps someone pick a manageable action and review it later. Introduce a student who wants to practise for an interview. Ask the group how the student could tell that they had practised.

**Minutes 3–10.** In pairs, take turns as student and mentor using a fictional situation. Give each pair three minutes per turn and one minute to compare answers. Ask “What do you want to improve?”, “What can you do this week?” and “When will you review it?” Agree on a short action and a date. For personal concerns, direct students to college support services.

**Minutes 10–15.** Open index.html in a browser. Select Career choices, Interview skills and Meera. Enter “Prepare for my first mock interview” with a future target date and three tasks. Draft an introduction, practise two answers and complete a mock interview. Rate starting confidence, save and log a session. Enter “Practise a 60-second introduction” as the next action. Tick the first task and reload to show 33%. Simulate a week passing, review the action and log a second session.

For a shorter demonstration, choose Try demo on the home page. Explain that the student has completed one of three tasks and has a check-in today. Review the introduction, record a confidence score and show the result in session history. Choose Restart demo to repeat or Exit demo to return to the home page. Demo changes stay separate from personal entries.

## Anonymous usability test

Invite five different volunteers who missed the survey. With their agreement, record only the fields below. Use a clean demo browser for each test. Ask “How much do you agree with ‘I know my next step’?” before and after, from 1 (strongly disagree) to 5 (strongly agree).

Give the volunteer a fictional scenario. Ask them to choose a mentor, save a goal, log a session, reload and review their action. Observe quietly. If they need a hint, record which step required help.

| Trial | Before | After | Completed without help? | Difficult step |
|---|---|---|---|---|
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |

Report the number who completed the flow independently, how many ratings rose, stayed the same or fell, and one improvement based on observations. The target is four independent completions out of five. Keep the target separate from measured results.
