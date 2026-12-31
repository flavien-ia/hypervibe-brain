# Changelog

## 0.29.5 (2026-12-31)

- **Your AI knows what it has at hand from the first message.** Since its memory moved into the brain, your AI no longer saw, as a conversation began, that a tool had its how-to or that a service was plugged in: it had to think of searching. It is now told, in a short page: the services plugged in and what each allows, the notes that say how your tools are used, and the lessons and decisions of the project whose folder is open. Titles only, about 1,800 tokens at most. You can pin a note there, or turn it all off (`atStart` in `brain.json`).
- **When search by meaning stops working, you are told, and why.** A spending limit reached or a key refused left every search on words alone, without a sign. The answer of the search now says it to your AI with the cause, `/brain:status` says since when, and the evening's alert tells you once when it lasts a day.
- **Repairing or changing the search by meaning is guided.** `/brain:add-embeddings` stopped when it was already on. It now takes up a failure from its cause, and guides you to another service, another model or another key. A conversation already open follows the change.
- **`BRAIN.md` says which components are really in place.** Written when the brain was created, it went on saying that a component was off after you had added it. A small block, kept up to date by the plugin, now says it; your own text around it is never touched.
- **The locks let more plain readings through.** Counting the lines of a protected file (`wc -l < file`), searching in the files `find` gives, or showing a passage with `sed` were taken for writings and refused. They pass; what writes, moves or deletes stays closed.
- **A call to the vault that takes too long is really stopped.** On Windows, a password manager that did not answer in time could go on running in the background after the brain had given up on it. It is now stopped with everything it had started.

## 0.29.4 (2026-12-30)

- **Your AI's memory stays where it is when the brain cannot take over.** On some computers, the settings of Claude Code keep plugins from running their hooks, the small programs that suggest your notes and hold the locks: a computer managed by a company, or hooks switched off in your own settings. The brain closed the memory of your AI all the same, with nothing in its place, and said nothing. It now says so before the start, moves and closes nothing, and keeps that step for the day the hooks run. The rest of your brain can be built meanwhile. `/brain:status` says it too.

## 0.29.3 (2026-12-29)

- **You can take a note out of your brain from the live view.** On the card of a note, the bin at the top says you do not want it: it leaves the map at once, and "Undo" puts it back. Until now, a note you deleted could return: a source wrote it again, or the AI that reads in the background made a new one of the same idea. Neither does any more, on any of your computers, and that AI is told what you took out so that it learns what has no place there. A seed you remove by answering the weekly letter follows the same rule. If you change your mind later, ask your AI for the note again.
- **The card of a note is easier to read.** Its head had grown line after line, with its status said twice and the buttons mixed with the rest. It now always keeps the same order: what the note is, its title, its nature and its date, then where it stands and what you can do. Changing the note and taking it out are two icons at the top.
- **One suspect line no longer stops the whole evening save.** On a computer where Gitleaks looks for keys before each commit (Hypervibe Code installs it), a made-up key in the documentation of a skill, or a title that looks like one, kept everything from being saved, with a message that named no file. The brain now asks Gitleaks which files it means, leaves those out, saves the rest, and names the file and the line. If the line holds no secret, tell your AI "this is not a secret, let the save take it": it is asked once. A real key still never leaves.

## 0.29.2 (2026-12-29)

- **A vault that is slow to answer no longer fails a source.** On a busy computer, an open vault can stay silent for a minute. The source that asked it for a key failed, and the evening's alert said so. It now waits, and runs again in the background ten minutes later at the earliest. You are told only if that second try fails too.
- **Checking your connections no longer counts as a breakdown when it is only slow.** With many connections, the evening's check could run past its time and be reported as broken. It now has more time, stops asking a vault that does not answer, and keeps what it knew of the connections it had no time to check: they come first the next evening.
- **Uninstalling names the copy of your AI's old memory, and offers to erase it.** On the day your AI's memory moved into the brain, a whole copy was kept on this computer, the projects you left out of your brain included. It stayed there after the uninstall, and nothing said so. It is now named at the first step. If you take the memory back, the window finds each file again, then offers to erase the copy. The cold copy, the settings kept from before and the text of the weekly task are named too.
- **The weekly review no longer waits for an answer nobody gives.** In the Manual mode, a review that ran alone stopped at its first question. It is now run once with you, right after it is set up: you give it the permissions it asks for, and the next ones run alone.
- **Your AI's memory is copied before anything in it is corrected.** When two files contradicted each other during the start, your AI could put them right before the copy was made. It now asks you, leaves the files as they are, and corrects the note in the brain.

## 0.29.1 (2026-12-28)

- **On a Mac, the conversations held before the brain can be read.** With several hundred of them, their list arrived cut and none was handed to the judge; only the new ones were. The list of a great many keys could be cut the same way.
- **The settings say what each reading is.** A source was shown under its technical name ("conversations-watch"), and every judge as "Its judge". They are now called by what they read: "Documents changed", "Judge of the documents".
- **Your conversations are no longer shown among your folders.** Watching a folder called "Claude Code" was enough: the brain took the reading of your conversations for the reading of that folder. The same went for any source that bears the name of a watched folder.
- **On a Mac, the plugins added in the Claude app are found.** The app keeps them in another place there than on Windows, where the brain did not look: the executive floor showed none of them, not even the brain itself, and the versions you had asked to install by themselves were only announced. Both places are now read.
- **A new computer is reminded of the plugins you uploaded.** The list of your plugins kept in the brain held only those of a marketplace; the ones added by their file in the Claude app are now in it, on every system.
- **The start no longer loses its thread.** Your writings, what your AI remembers of you and the months of your mail were read inside the conversation of the start, which grew so long that it could forget the parts that were left. They are now read by subagents, several at once, each with its own share, while you go on with your AI. When a conversation has to be summarised, your AI asks the brain where the start stands before going on, and it only says that the start is finished when nothing is left.
- **The live view shows that your skills are on their way.** The crown of your skills and plugins can take a few seconds to be read when the view opens, and nothing said so. A grey crown now holds its place, in the shape of the last one you saw, with a light going round until the real one comes.
- **Creating a key is guided gesture by gesture.** For a key, an app password or an account, your AI now says where to look on the screen, which button to click and what to type, one gesture after the other, and opens the page for you. A small window repeats it all, and is where the key is pasted: no more file to edit by hand. The key of search by meaning is tried on the spot, and the window says what to fix.
- **Stars show when you paste a pass or a password.** Nothing showed at all, and you could not tell whether it had been pasted. A pass cut in two lines by the window is also put back together.
- **One window once the app is installed.** Installing the live view as an app left two brains open, the first window and the app's own. The first one now closes by itself.
- **Zooming with two fingers follows your fingers.** Spreading them on a trackpad hardly moved the map. In Safari too.
- **The start no longer forgets the weekly review.** With an evening save already set up, it took the step for done and never offered the review nor its letter by email. It now offers all three together, and comes back to the review until you say yes or no.
- **Approving opens the right place at the first try.** On a computer that asks for your own gesture (your fingerprint, your face or its code), your AI could open a small window that closed at once without asking anything. It now goes straight to the page where you give that gesture. A window that has nothing to ask is no longer opened.
- **The start says why it asks for a pass to your Claude account.** It asked for a "token" without saying what it was for. It now explains that another Claude reads during the day while you are not there, why your usual sign-in is not enough, what you miss without it, and that there is nothing more to pay. You can do it later.
- **Your HyperMic meetings are a source of their own.** If HyperMic, which transcribes your meetings and calls, is on your computer, your AI now offers to make it a source, even when you installed it after your brain. Each meeting is read once and to its end, the same day, and what was decided, promised or learnt enters the brain. It has its own circle on the map. If its folder was among your watched folders, it leaves them, so nothing is read twice, and the notes already made stay.
- **The map no longer shows your plugins before you are asked.** The crown of your skills and plugins was drawn as soon as the live view opened, long before the start asked whether you wanted an executive floor. It now appears when you say yes, and stays away if you say no. The "Harnesses" box in the filters still shows or hides it, and your choice is remembered. If your skills already live in your brain, nothing changes.
- **One map, the live view.** The older one is gone: `/brain:viz`, with its page on your computer and its private app built with Hypervibe. Use `/brain:live`. If you had made that page, it stays in the `viz` folder of your brain but is no longer refreshed: you can delete it. If you had built that app, it stays yours, without new data from your brain.
- **Search by meaning asks for a key that can do nothing else.** Your AI now guides you to an OpenAI key made for this alone: "Restricted", with only "Embeddings" allowed, and a limit of $5 a month. That key also goes before any general OpenAI key of your computer, which used to be taken first. If search by meaning is already on for you, it goes on as it is.
- **The titles of the notes stay readable when you zoom.** The live view wrote them all at once, over each other. They now come little by little as you come closer, the most linked notes first, and never one over another. A light ground keeps the dots from showing through the letters.
- **The settings say when your conversations are not read.** Claude Code has its circle on the map in every brain, but the settings left it out as long as the live reading was off. It is now always in the list, marked "reading off", with the sentence to say to your AI to turn it on. Its card on the map says it too.
- **Your mail can be read the same day.** It was read once a week, during the review. A small program of your computer can now look at your mailbox every 30 minutes, without any AI, and the Claude in the background reads an exchange that concerns you once it has gone quiet. It only reads: nothing is sent, moved, deleted or marked as read, and no text of a mail is kept. You create an "app password" for it, in a window your AI opens. Say "read my mail during the day". Outlook and Microsoft 365 no longer accept such passwords: their mail is still read every week.
- **The settings no longer promise a rhythm nothing kept.** "Every evening" could be chosen for a source your AI reads itself, but only the weekly review read it. The settings now say so, with the sentence to say to have it read during the day.
- **Edit a note by hand.** A pencil at the top of a note, in the live view, opens its title and its text in an editor. What the brain keeps up to date by itself stays out of it. If the note changed meanwhile, nothing is written over and your text stays in the window.
- **A watched folder is read to its last sub-folder by the weekly review too.** It stopped at the sixth level.
- **The program the background reading needs installs itself.** Reading during the day needs Claude's command-line program, which the Claude app does not bring. Your AI sent you to a web page to install it. It now installs it by itself with Anthropic's own installer when it is missing, and tells you.
- To update: nothing to do if you let new versions install themselves. Otherwise say "update my brain" (`/brain:update-brain`), or upload the new zip in Claude.

## 0.29.0 (2026-12-25)

- **Your skills move into your brain only if you say yes.** The start now explains what the move changes, then asks one question: all of them, or none. Until now, the evening save could move them all the same, even after a no. Those already in your brain stay there.
- **Your AI's memory comes with the brain.** It is said at the very start, with one agreement for the whole, and it is no longer an option on the way: what your AI remembers becomes notes of your brain, and what it learns afterwards is written there. All of it is read in one go, and you are told beforehand that this can use a good part of the credits of your plan. If the limit stops it, the reading goes on by itself in your next conversation, and meanwhile your AI knows where to look for what is not read yet. An AI that had kept nothing yet now writes in the brain from the first day. Uninstalling the plugin gives its memory back, with what it learnt meanwhile.
- **The memory of Codex, OpenCode and Antigravity too.** In each of them, the plugin now brings that AI's own memory into the brain, and gives it back when you uninstall. It is turned off in the settings of Codex and OpenCode. Antigravity has no known switch: what it still writes by itself comes into the brain as it goes.
- **A brain can be created from any of the five AIs.** In the version made for another AI, the creation stopped on a missing page, and the brain's tools never started in Codex. A brain now has the same files whatever the AI, with a page at its root that every AI reads.
- **When your AI may not touch its own memory, you do it with one yes.** Codex tells its AI never to edit its memory files. Where that is so, a small window opens, says what will be copied, set aside and turned off, and waits for your yes.
- **Only you approve what runs, whatever the AI.** In Codex, OpenCode and Mistral Vibe, a confirmation asked in the conversation could go through without you. Nothing is approved there any more: a small window opens, where you answer. A guard of yours that asks before an action now refuses it in these three.
- **A note whose accents were lost is refused.** On Windows, an AI that works in PowerShell could write "ferm?e" for "fermée". The note is now refused, and the AI is told how to write it whole.
- **Updates can install themselves.** If you uploaded the zip, the start now asks whether new versions should install themselves. With your yes, the plugin looks about once a day, installs a new version in the background and tells you at the next conversation. A version its author did not sign is never installed. Without your yes, one sentence tells you a version is out. Nothing of your computer or your brain is sent.
- **An update in Codex, OpenCode, Antigravity and Mistral Vibe too.** `/brain:update-brain` there told you to upload the zip in the Claude app, which does nothing for them. It now downloads the version made for your AI, checks the author's signature, puts it in place, and keeps the previous one if anything goes wrong.
- **Uninstalling says the right gestures for your AI.** The last step only told where to click in Claude. It now names what to remove in Codex, OpenCode, Antigravity or Mistral Vibe.
- **The start offers the view its own icon.** The view could already be installed as an app, but nothing told you. Right after it opens, your AI now gives you the two gestures of your computer, for the taskbar or the Dock, with Chrome, Edge or Safari.
- **On a Mac, the view opens through its own icon.** Once installed as an app, it still opened in a window of the browser when your AI opened it.
- To update: upload the new zip in Claude. If you then say yes to the updates that install themselves, it is the last time. In another AI, follow the `INSTALL.md` of its archive.

## 0.28.0 (2026-12-24)

- **One refused note no longer holds back the whole save.** A brain may have a check of its own before each commit. When it refused a note, nothing was saved at all, evening after evening. The files it names are now set aside, you are told which and why, and everything else is saved.
- **A save that failed no longer stops the next one.** It left its files half prepared, and the saves that followed could fail on them even once the cause was fixed. It now puts things back as they were, and a save goes through what an older version left behind.
- **A note removed is always saved as removed.** When it looked much like a note just written, its removal could be left out of every save.
- **A guard for Bash watches every way to run a command.** Claude can also run one with PowerShell on Windows, with its Monitor tool, or in the terminal of its app. A guard you had wired for Bash alone let through what went by the others, and nothing said so. Your guards already in place are put right by themselves, with nothing to approve again.
- **The plugin's own programs run from its own folder.** When Claude stood in the plugin's folder, the lock that protects it refused even the commands of the start that only read. They go through now; what would change the plugin is still refused.
- **The start asks how far back to go.** Before anything is counted, you choose one month, three months, one year, or a date, for the documents of your folders and the people of your mail. Until now the documents went back thirty days, and nothing told you that they could go further.
- **Codex, OpenCode and Antigravity have their logo on the map**, in place of their initials.
- **The map shows only what feeds your brain.** The "Inner workings" circle is gone: the tasks it held work on the brain itself and read no tool. They still run: the settings show them under "Inner tasks", with their last run and what stopped them.
- **Each tool sits where it belongs on the map.** One whose content is only listed, never turned into notes, is now among the data your brain can look up, and no longer among its sources too. The folders your brain follows are among the sources alone.
- **The settings open on your sources.** The list is on the left, the source you open is on the right. It stays in sight while you read a long one. Under it, in the same list, the inner tasks and what runs.
- **Two settings are gone.** The view has one background, the Hypervibe night. When something waits for your accord and the view is closed, a small window of the brain tells you, always.
- **A new source gets its logo.** When your AI adds a source that reads a service, it now looks for its logo in two free libraries, then on the service's own site. Only the name of the service is sent. When there is none, the circle keeps its initials.
- To update: upload the new zip in Claude.

## 0.27.2 (2026-12-23)

- **Very long conversations are read.** A conversation file of more than half a gigabyte, which Codex reaches by keeping the outputs of its tools, was passed over and nothing said so. Files are now read a piece at a time, whatever their size. A Codex conversation that goes on in a second file is read as one.
- **The watch over your conversations is fast again.** Codex's files were read whole at every pass, until the pass was stopped by its time limit. Each is now read once, then only what was added to it. A first pass over a great many conversations keeps what it has read and goes on at the next one.
- **The work of Codex's sub-agents is no longer taken for yours.** Some of their files could pass for a conversation of the person.
- **Your judges read what they are given.** On Claude Code, a judge often wrote a permitted command in a way its rules did not recognise. It was refused, and the whole pass ended with nothing read. A judge no longer has a command line: it calls the brain's programs directly, as it already did on the other AI. There is nothing new to approve.
- **What could not be read is no longer counted as read.** After three failed tries, a conversation or a document was marked as read. It now waits, is tried again after a day, then less and less often, and the brain tells you how many are in that case.
- **More of what you say is read.** Your answers to questions with choices, the messages you send while your AI is working, and the questions Codex asks you were passed over. A long answer now keeps its end, where the questions usually are. A conversation you take up again starts with what your AI had just said.
- **Everything your brain reads is on the map.** Each AI whose conversations are read has its circle. So has a tool a source names without describing it. The sources that read no tool are together in "Inner workings". A source that runs can no longer be missing.
- **The alert says why.** When the list of conversations does not come, the message now names the cause, such as a pass stopped after 8 minutes.
- To update: upload the new zip in Claude.

## 0.27.1 (2026-12-23)

- **Your AI can write in your brain without being refused.** The lock that protects the plugin's own files refused any command that merely named its folder. A note your AI captured was refused when the path of the capture program was kept in a variable, which is how most commands are written. The lock now looks at what a command does. Reading the plugin, running its programs or naming it goes through. Writing, moving or deleting one of its files is still refused. What it cannot tell is asked to you.
- **Your own gestures stay yours.** Lifting a lock or approving a program is now recognised when a command spells it through variables. One such spelling went through.
- To update: upload the new zip in Claude.

## 0.27.0 (2026-12-23)

- **The brain can be uninstalled.** `/brain:uninstall-brain` shows what goes and what stays, then opens a window where you confirm. It takes away what the plugin laid on this computer (its rules, its background programs, its lock on Claude's memory). It offers to give your AI back its memory, with what it learnt since, and your skills, scripts, instructions and guards. Your notes, your brain's folder and your vault stay. Start again later, and the brain finds its place.
- **Fewer refusals.** The settings of your projects are free again, and so is a command that only reads or names a settings file. Your AI can write a guard for you: it runs only once you approved it. Removing a guard, taking a hook out of your own settings or switching off the plugin is now asked to you instead of refused. As long as you have no brain, nothing is locked.
- **A guard comes in from a home folder whose name has a space.** It used to be refused.
- **It works on more computers.** On Windows, an account whose name has an accent no longer stops the evening save, the live view and the vault's installation from starting. Claude is found when it was installed by npm, and on a Mac or Linux when it is in the folder Anthropic's own installer uses.
- **A hook of the brain never fails a conversation.** When one of its small programs cannot start, Claude goes on without an error.
- **The vault can wait.** You can keep it for later in the start. The start comes back to it at the end, and your brain asks for it when something needs a key. No password window opens when nothing needs one.
- **A key is never used without your yes.** An OpenAI key left on the computer for another project no longer turns on the search by meaning: you turn it on, or you give the brain its own key.
- **An online copy that no longer leaves is said.** When GitHub refuses the evening save, you are told. Your notes are still saved on your computer.
- **The daily limit of the background readers holds.** "Refresh" passes it for one reading only, and asks first when a large catch-up waits.
- **Your text is kept as you wrote it.** A dollar sign in a captured note, an apostrophe in a list, an accent in the name of a field no longer damage or hide anything.
- **The online copy keeps your contacts' mails apart.** A key without the right to read addresses no longer sees them as the source of a note, and archived notes stay out of its searches.
- **After an update by zip, the background programs follow.** They used to keep running the previous version.
- **A note written just before a question is found on a Mac too.** It could be missing from the answer until the next question.
- To update: upload the new zip in Claude.

## 0.26.0 (2026-12-21)

- **Your AI gets a whole answer in one question.** Asked for "my talks of March 2025", it used to search, receive the ten closest notes, open them one by one, and still miss some. It can now list every note that passes a filter, with how many there are, by the day things happened and not only the day a note was written. It can filter on what your notes carry (a date, a number, a box ticked, a link to another note), whatever names you gave those fields: your brain tells it which fields each kind of note has. And it can read several notes in one call.
- **It says when your brain holds nothing.** A search by meaning always returns the least distant notes, even when none answers. Each of them now says how close it is, so that your AI can tell you your brain has nothing on a subject.
- **A note asked for by its title comes first.** In a large brain, a person asked for by name could come second, behind a note that mentions them often.
- **No more wait between two questions.** Before each answer, the brain read the date of every note to know whether its index was up to date: about a tenth of a second for a thousand notes, half a second for ten thousand. It now watches your notes' folder and reads it again only when something moved.
- **The first question of a conversation no longer pays for the others.** The brain gets ready as the conversation opens. When the key of the search by meaning is in your vault, it is asked then, without holding the answer to anything else.
- **Questions sent together are answered together.** Three searches your AI sends at once no longer wait for one another.
- **A note you just wrote is found at once.** While the brain was computing the search by meaning of a note, it held its index: a note written during those seconds was missing from the answers until it had finished. It now lets the index go while it waits, and a note written meanwhile is found right away.
- **Your online copy lists every note too.** An online agent can ask it for every note that passes a filter, by the day things happened, as on your computer. For this, the fields of your notes (a date, a number, a tag) now go to the copy with their text. Those of a private note stay on your computer unless you chose to copy your private notes, and a key without the right to private notes never reads them. The server of your copy must be brought up to date once: `/brain:add-cloud`.
- **The field that dates your notes is yours to name.** The brain reads the day of a talk or of a publication to know whether the activity around a note is recent. It looked for three field names; `activityDate` in `brain.json` now names yours.
- **What it costs.** Each conversation opens with about 600 tokens more than before, the description of the new arguments (about 340 for an agent on the online copy). One question that needed ten calls now needs one.
- Nothing to do in your brain: its index is rewritten by itself, once, at the first question.
- To update: `/brain:update-brain`, or upload the new zip.

## 0.25.0 (2026-12-20)

- **Your guards answer faster.** Each guard of your brain ran in its own program, and Claude starts every guard of a moment at once: on a busy computer, starting those programs one after another took long enough for a hook to run out of time, and Claude then let the action through unchecked. Your guards that watch the same tools at the same moment now run together in one program, each still checked against what you approved, and the strictest answer wins: a refusal over a question, a question over a plain yes. Five guards answer in the time of one.
- **Placing your guards gathers them.** When your guards are placed in Claude's settings, the ones of a same group (same moment, same tools) are put on one line, with the longest time limit of theirs. Guards wired before are gathered the next time they are placed. Guards that watch different tools stay apart: give them the same tools in your brain's guards.json if you want them gathered.
- **One mail for one cause.** When the plan's weekly limit, the network or the token stops several judges, you get one mail naming them all, instead of one per judge.
- To update: `/brain:update-brain`, or upload the new zip.

## 0.24.0 (2026-12-18)

- **A guard that waits for your approval no longer stops your commands.** Until now, a guard of your brain that had changed, that came with your brain and was never approved on this computer, or that was approved without your gesture, refused everything it watches while it waited, and most guards watch every command of the terminal: one guard waiting stopped every command, in every conversation. Now the version you approved keeps running in its place, from a copy kept on your computer, and the new one waits for your approval. A guard never approved on this computer does not run and blocks nothing. No version you did not approve ever runs: a copy is used only when it is, to the byte, what you approved.
- **You see what runs meanwhile.** The card of a guard in the live view has a line "What runs", and the question that asks for your approval says what runs until you give it.
- **The AI cannot touch what your guards rely on.** The copies of your approved guards, and any file of your brain a guard uses outside its own folder, are closed to the AI, as your guards already were.
- **The live view.** The Refresh of a tool's card is now a small icon beside its name. The ring of your harnesses, ticked from your last visit, no longer stays empty when the view opens right after an update.
- **Less at the opening of each conversation.** The plugin no longer checks Node there: its start skill checks it and installs it when needed.
- To update: `/brain:update-brain`, or upload the new zip.

## 0.23.1 (2026-12-15)

- **Three ways around the locks are closed.** A tool that sends a file of your computer elsewhere (publishing a page, uploading a file to a browser) was not looked at, and could have taken a key of your live view out of the computer: every tool of another server is now looked at, and the ones that only read are left free, opening a file in your editor among them. Lifting a lock or approving a program, written with quotes or a backslash, is now recognised as your own gesture. And the AI can no longer switch off or remove the brain's plugin with `claude plugin disable` or `uninstall`: that stays yours.
- **Two names brought up to date.** The map of your brain, published as a web app, now calls Hypervibe Code by its current name, and a message about your keys points to the plugin's own update skill.
- **The plugin follows the Harness Creator of December 15.** Its version number now lives in one place, and its vault module is brought up to date. Nothing changes in how you use it.
- To update: `/brain:update-brain`, or upload the new zip.

## 0.23.0 (2026-12-13)

- **The weekly letter is short.** It opens with what waits for your answer, the proposals and the notes to forget. What the brain did without you comes down to three figures and a link.
- **The page of the week.** That link opens a page of the live view with three tabs: the new seeds, what the machine wrote, the promotions and collisions. A click on a note unfolds its text, and a write can be taken back from its line. The link opens on the computer where your brain lives.
- **The work journal no longer stops.** Past 2,000 lines, it forgot each conversation it had just noted, and the review saw almost none of the projects you worked on.
- To update: `/brain:update-brain`, or upload the new zip.

## 0.22.0 (2026-12-12)

- **You restart your brain yourself.** Two programs keep a brain alive on your computer: the live view, and the one that runs your sources. The Settings of the view now show both in a card, "What runs", with a button that stops them and starts them again. With the view installed as an app, a right click on its icon offers the same, and the request goes to the window that is already open instead of opening a second one. While your brain restarts, the opening screen covers the page until it is back.
- **A view that stopped comes back by itself.** When the view's program dies, the one that runs your sources starts it again within two minutes, as long as the view is set to start with your session.
- **Your brain tells you when something waits for your accord, even with the view closed.** What waits for your accord does not run, and a guard that changed has what it guards refused: until now you learned it from the banner of the view, or from a refusal. A small window of the brain now appears in a corner of the screen, with a button that opens the accord page. It comes once for each thing, after two minutes, never while the accord page is open, and at most once a day as a reminder. Nothing is approved in that window: your gesture stays on the accord page.
- **You choose how you are told.** In the Settings of the view: a window of the brain (the default, which also shows when your computer is in "do not disturb"), a notice of the computer, or nothing. The program that runs your sources does the telling, so it has to be on. Seen on Windows; on macOS and Linux the window is the system's own dialog, not tried on a real computer yet.
- **The vault module is at 1.2.6.** A vault is taken for closed only when its own tool says so, and a check that cannot reach the server is asked again instead of being read as a refusal. The window that asks for the vault's password says which program asks for it.
- To update: `/brain:update-brain`, or upload the new zip.

## 0.21.1 (2026-12-11)

- **The skills work again where the plugin is installed.** Since 0.20.0, a lock keeps the AI out of the plugin's own folder wherever it is installed from its zip or from a marketplace. That lock also refused the plugin's own programs when a skill ran them: capturing a note, starting the live view, running a source, updating the plugin. Only a few readings went through. A program of the plugin that runs changes nothing of its folder, and it goes through again. The folder itself stays closed: a file of it handed to a program, an output sent into it, a command that stands in it are refused as before, and lifting a lock or approving a guard stays your own gesture.
- **From 0.20.0 to 0.21.0, update by uploading the new zip.** On these versions the update skill is refused by that same lock. Download the zip from hypervibe.fr/brain and upload it in the Claude app (Customize > Plugins > Upload a plugin), or run `/plugin marketplace update` if you installed from the public repository. From this version on, `/brain:update-brain` works.

## 0.21.0 (2026-12-11)

- **The start and update skills carry the plugin's name.** `/brain:start` becomes `/brain:start-brain` and `/brain:update` becomes `/brain:update-brain`, as in every Hypervibe harness. What they do does not change. From a version before this one, you still update with `/brain:update`; once this one is installed, with `/brain:update-brain`.
- **The plugin says what it touches.** A manifest at its root lists the tools the plugin reaches and the right it takes on each: git and GitHub for the backup, Cloudflare for the online copy, OpenAI for the search by meaning, your vault, Claude Code itself, your computer's scheduler, the mail service of your alerts, and your mail and calendar, read only. The tools you connect yourself for your own sources are yours, and are not listed there.
- **A word when Node is missing.** At the start of a conversation, the plugin says when Node is absent or too old on your computer, where it used to fail without a word, and the start skill says how to install it.
- **The vault module is at 1.2.4.** Nothing changes in what you do. A key is written to your vault in one step, and the module can list, read and write several keys at once, which other Hypervibe harnesses rely on.
- **One form for the documentation pages.** Each page is titled with the name of its skill, and its English section is called "How it works".
- To update: `/brain:update` (`/brain:update-brain` once this version is installed), or upload the new zip.

## 0.20.5 (2026-12-10)

- **Four ways the AI could grant itself what a lock refuses are closed.** The locks keep the AI out of your guards, of the memory folders and of the settings that wire them. A security review found four ways around them: a variable that told the locks to look at another home, a command tool they did not read, a settings file named in pieces, and an approval asked in a terminal that a program could give. What is let through is now read a second time as the computer itself, and the AI no longer sets such a variable in the platform's settings; the Monitor tool is read as the command tool it is; a settings file named in pieces can still be read, never written; and every approval given in a terminal waits for a word shown at that moment and typed back at the keyboard.
- **A harness is read where Claude Code runs it.** A plugin installed from a marketplace that is a folder of your computer runs from that folder, at every session; Claude Code's registry still names a copy it made on the day of the installation, which it never reads again. Your brain read that copy: once the folder held a newer version, it went on showing the old skills, hooks and version, looked for the keys the old skills name, and could start the old copy of its own view. It now reads the folder Claude Code runs. `/brain:update` also recognises a brain installed that way, where it answered that it did not know how it was installed.
- **A key added from another computer is found.** The vault module (1.2.1) synchronises Bitwarden again, at most once a minute, before saying that a key is missing: a key added or shared elsewhere since the last synchronisation is no longer reported absent.
- **The review reads a source address written as in a link.** An address that carries `%20` or an encoded accented letter is decoded before its file is looked for, and the source of an archived note or of a conversation is no longer reported as gone.
- To update: `/brain:update`, or upload the new zip.

## 0.20.4 (2026-12-08)

- **A source that crashed says why.** When one of your brain's programs stopped on an error, the evening's mail kept the last three lines it wrote: for a crash, the braces that close it and the version of Node ("exit 1: } | } | Node.js v24"), which says nothing. It now keeps the line that names the error, what it went on saying, its cause when it carries one (a server that could not be reached, for one), and what the source said after it. A program that stops without crashing still says its last three lines.
- To update: `/brain:update`, or upload the new zip.

## 0.20.3 (2026-12-08)

- **A harness installed by the Claude app is back on the executive floor.** A plugin you give to the desktop app (uploaded there) is kept by the app in a list of its own, which Claude Code's registry does not know: such a harness had left the floor of your brain while it went on running. Your brain now reads that list too, and shows these harnesses with the others, their skills and their hooks. It has no switch for them: the app decides what a session is given, and the view says where to switch them (Customize > Plugins). What comes from the catalogue of the app's maker is the app's own, and is not listed as a harness of yours. Seen on Windows with the Microsoft Store's app.
- **The crown of the harnesses comes with the map.** The view read every skill of every harness anew at each opening: seconds on a computer with many skills, during which its server answered nothing else. It now keeps that reading, gives it at once, and reads a fresh one behind, which it draws only if something changed.
- To update: `/brain:update`, or upload the new zip.

## 0.20.2 (2026-12-07)

- **The evening's mail tells you the right way to say yes.** When a program of your brain waits for your OK, the mail told you to click Allow in a confirmation of the conversation. On a computer where you turned the gesture on, that confirmation never came. The sentence to say to Claude stays the same; the mail now says what follows it on such a computer: Claude opens the accord page, you read what changed, click Allow, and give your gesture.
- To update: `/brain:update`, or upload the new zip.

## 0.20.1 (2026-12-06)

The accord page, after its first evening of use.

- **A thing that changed is always shown as changed.** Once the computer's gesture was turned on, what had been allowed before waited for it, and a program that had changed since was put among "nothing changed in them", then allowed with the rest without its changed lines being shown. It now stays under "this file has changed", with what changed in it, and the gesture asked right after turning it on covers only what truly did not change.
- **The accord page has a key of its own.** A cookie knows a name, never a port: the one 0.20.0 gave the page at `localhost` was the view's own key, sent by the browser to every other server opened at `localhost` (a project you develop, a remote server reached through a tunnel). The page now has its own key, good for its own routes only; the view's key is only ever given at `127.0.0.1`, and the one left at `localhost` is taken away at your next visit.
- **Two gestures, never three.** Turning the gesture on is one; saying yes is the other. When only what you had allowed before waits, that yes is asked at once; when something new or changed waits too, the list holds everything, ticked, and its one button says yes to all of it.
- **The button is in the page, at its top.** It was in a bar at the bottom of the window, out of sight when the window was taller than the screen. It now stays in view while the list scrolls.
- **The list is always shown.** A brain that arrives says first what it brings, in one sentence, above the list: no separate screen hides what you are saying yes to.
- **"Back to my brain" opens your brain in its own window** (its installed app when there is one), and closes the accord page.
- To update: `/brain:update`, or upload the new zip.

## 0.20.0 (2026-12-06)

Your OK is asked once per cause, the live view shows what waits, and your yes can be your computer's own gesture. Your brain also serves the AI you use, not only Claude Code.

- **What waits for your OK is asked once per cause.** One shared file of your brain changed, twelve programs ran with it, and you were asked twelve questions in a row. It is now one question: the file that changed, what changed in it, what runs with it, and one yes. You may still choose among them. The terminal and the confirmation in the conversation both work this way.
- **The live view says what waits, and has a page where you say yes.** A banner at the bottom of the map ("5 items wait for your OK") opens the accord page: each cause said once, each item in plain words (what it is, what it says it does), everything ticked, one button.
- **Your yes can be your computer's own gesture.** On the accord page, turn it on once. From then on, what runs by itself on that computer needs your fingerprint, your face or the computer's code (Windows Hello, Touch ID). The gesture signs exactly what you were shown, and that signature is checked again each time the thing is about to run: a program that writes an approval in your settings obtains nothing. There is no key to plug in and no administrator right to give. A computer where you do not turn it on goes on as before. Checked so far on Windows with Chrome; `docs/approbations.md` says what it does not protect from.
- **A brain that arrives says what it brings.** "This brain arrives with 12 programs, 3 guards and 35 skills": allow everything, or choose. `/brain:start` opens that page when your brain arrives on a computer.
- **Your AI works in your brain as in the folder of a conversation.** In Claude Code, your brain's folder is declared as one more folder of work, once: your AI improves a skill or corrects a note there without a question at each change, as your own mode says. What guards it stays closed to it. If you would rather be asked each time: `node scripts/access.mjs off`.
- **Your brain serves the AI you use.** The plugin knows which AI platform it runs in (Claude Code, Codex, OpenCode, Antigravity, Mistral Vibe). Your instructions, your skills, your scripts and your guards are placed where each platform reads them, and the judges run on that platform's own program.
- **The conversations judge reads your conversations with every AI of the computer**: Codex, OpenCode and Antigravity beside Claude Code.
- **Your brain keeps when each scheduled task runs and which services are plugged into your AI.** The keys page of the view shows these services (their names and addresses, never a value).
- **A skill made in your AI's own folder comes into your brain by itself.**
- **What keeps your guards running is closed to your AI**: it can no longer take a hook out of Claude Code's settings, switch every hook off, or disable the brain's plugin.
- **In the live view**: the filters open from a round button beside the views, every icon button of the map is round, and the notice of an empty brain stands inside the brain's own circle and follows the map.
- To update: `/brain:update`, or upload the new zip.

## 0.19.0 (2026-12-04)

Everything your AI uses now lives in your brain, and `/brain:start` is the one door, on any computer.

- **A brain that arrives on a computer brings your AI's whole setup back.** Install the plugin, run `/brain:start`: it finds your brain (in a folder, on your GitHub, at an address you give, or as a cold copy), then puts back your skills, your scripts, your guards and your instructions, and offers the scheduled tasks and the plugins your other computer had. You choose which ones come back; nothing is installed by itself.
- **`/brain:add-second-computer` is gone: the start does it.** When your brain arrives on a computer, it says where it lived before, and the start asks one thing: do you still use it there? If not, nothing more to decide. If so, you say which computer runs it. Every computer stays a full one, where you read and write; one of them follows your sources and makes the weekly review.
- **The save takes your whole brain.** Until now it took your notes and a few settings: your skills, your guards and your instructions were in the brain's folder and in none of its saves. Everything your brain's `.gitignore` lets through is now saved, a file that changes resting thirty minutes first.
- **No secret leaves with a save.** Before each save, what it adds is read: a file whose change seems to hold a key or a password stays out, the rest is saved, and the evening mail tells you which file and which line, never the value.
- **Your scripts live in your brain.** The programs your skills call (`~/.claude/scripts`) move into your brain in one go and stay reachable where they were. On another computer they are asked once, with the rest; nothing is asked when a script runs.
- **Your instructions to your AI live in your brain.** What you told your AI about you goes into `executive/AGENTS.md`, and what is one computer's own (its tools, its paths) into a file that bears that computer's name. Claude Code reads both through two lines of its global instructions, and your AI no longer writes there outside the plugins' blocks: a new rule goes into your brain, where it follows you.
- **What cannot be moved is copied.** At each save: Claude Code's settings on this computer (for reference; refused if they seem to hold a key), the instructions of your scheduled tasks, and the list of your plugins with where each one comes from. None of it goes to the online copy.
- **Your brain forgets, like a memory.** Each note has a memory that fades when nothing uses it and comes back with use. The weekly letter proposes a few faded notes to archive, never more than ten; you keep or let go. Decisions, lessons and records are never proposed. An archived note leaves the search, not the brain.
- **A reader that waited for your approval catches up without asking.** What gathered while a background reader waited for your yes is read once you approved it, without the question it asked before reading a large backlog.
- **The keys page opens at once**, shows the skills that use each key without unfolding it, and the view speaks of "your AI" throughout. The building panel names each step of the start.
- **The reminder to reload plugins is only shown when something really changed**, and the lock of your guards no longer refuses a command that merely holds the word in a sentence.
- **To update**: `/brain:update`, or download the new zip from https://hypervibe.fr/brain and upload it in the Claude app.

## 0.18.1 (2026-11-30)

- **You approve what waits in your brain from the conversation itself.** Say "approve what waits in my brain" to Claude: the confirmation Claude Code shows you lists what is new or what changed (which files, since when, and what the last change says), and you click Allow. Your AI cannot answer that confirmation for you. The terminal window stays for when no confirmation can be shown.
- **The window says what it asks in plain words.** Enter alone no longer leaves everything waiting: it asks yes or no, and "details" shows the files and tools first. At the end it says what is still stopped and how to come back to it.
- **The evening mail tells you what waits, and the sentence to say.** A program that waits for your approval is no longer reported as a failure every evening: the mail says which one, why it stopped, and what to tell Claude to start it again. The weekly letter does the same.
- **To update**: `/brain:update`, or download the new zip from https://hypervibe.fr/brain and upload it in the Claude app.

## 0.18.0 (2026-11-29)

A security release, after a full audit of the plugin, of the cloud copy and of the update.

- **Nothing in your brain runs on a computer before you said yes there.** Your guards, your skills, your brain's programs, its background readers, the services your keys are sent to and the folders it watches are each approved on each computer, in a window that shows what each one does, and asked again when they change. What was already running is approved once, as it is, at the update.
- **A guard that changed no longer decides.** Your guards run through a small launcher that checks they are the ones you approved; one that was changed is not run, and what it guards is refused until you have looked at it.
- **A background reader can do less with what it reads.** It only gets tools of known kinds, cannot copy a file of your computer into your brain, starts without the keys of your session, cannot choose where a note says it comes from, and a lesson or a decision it draws is a proposal the weekly letter shows you, never a rule.
- **What your AI is shown from your brain says what it is.** A suggestion written by a machine says "seed, not validated" and where it comes from, and a lesson a background reader drew from a document is no longer listed among your lessons before you validate it.
- **An update is installed only if it carries the author's signature.** Each version is signed and the plugin carries the matching public key: neither the site nor GitHub can sign in the author's place. An update never goes back to an older version. Your current version reaches this one the old way; from here on, every update is checked.
- **The locks hold against the ways around them.** The memory's lock and the guards' lock read a path as the disk does, and let only a plain reading name a locked place; lifting a lock or approving something is yours alone, in your own terminal.
- **The live view gives its key only to the window you open.** `/brain:live` opens it with a code that serves once; any other program that asks for the page gets a screen that says how to open the view. Your AI no longer reads that key, nor the background readers' access, with a tool or a command that names them.
- **Your skills no longer go to the cloud copy unless you choose it, and never with a secret in them.** A skill that seems to hold a key, a password or a server's account stays on your computer, and Claude tells you which line. `cloud: false` at the head of a skill keeps it there whatever happens.
- **The cloud copy gives away less.** An online agent without the right to email addresses can no longer work them out, a private note you did not choose to copy leaves by its title only, removing an agent's key tells the truth when Cloudflare cannot be reached, and nothing readable stays on your disk after a sync. `cloud.mjs empty` empties a copy nobody reads yet.
- **You can switch off one of your skills, or a whole plugin, without losing it.** Ask Claude ("switch off the skill X") or use the switch in its card in the live view. A skill leaves Claude Code at once and stays in your brain; a plugin goes off at your next session, or at once when you type /reload-plugins, which a conversation already open reminds you of. Your brain remembers it on your other computers, and another AI plugged into your brain leaves those skills out too. What is off stays visible in the live view, and a plugin that checks your AI's actions is never switched off without your yes. A guard has no switch at all.
- **Your brain tells you when one of your skills seems to hold a key or a password**: when you bring a skill in, in `/brain:status` and in the skill's card. Where it is, never its value.
- **Your brain lists the keys of your Hypervibe vault**: their names and fields, what each is for, how to use it and which of your skills names it, never a value. Your AI reads it before saying it has no access to a service, and the live view shows it behind the key button. The brain now carries the Hypervibe vault itself (Bitwarden or 1Password), so a Hypervibe harness is no longer needed to keep your keys there; with several copies on the computer, the newest answers, and all share the same session and the same choice of vault.
- **The vault is part of the start.** `/brain:start` sets up the vault of your keys in its first part, before the brain (it is a prerequisite, and cannot be declined), and lists your keys in your brain with the executive floor. A vault session that is over is locked for real when a session of Claude starts, as the Hypervibe harnesses do.
- **The live view has one design, Hypervibe, and you choose the background it stands on**: Black, Night blue or Hypervibe night, in the settings, under Appearance.
- **The brain needs Node 22.16 or later.** The full-text search it relies on is not in Node before that version.
- **macOS and Linux are tested as Windows is.** Every test now runs on the three systems and on Node 22.16 and 24, and the first run found what one Windows computer could not: a skill brought into a brain reached through a link (as a Mac's temporary folder is) is seen in its place, the locks read a path written with backslashes on macOS and Linux, the journal no longer counts an event twice when its file is replaced (Linux), two backups of Claude's memory made in the same second no longer overwrite each other, and on Node 22 the reason of a failure is no longer hidden behind a warning.
- **Smaller things**: the usage journal no longer keeps the first words of your messages and forgets after ninety days; `/brain:status` tells you when other accounts of the computer can write in your brain's folder; after an update of the plugin, the online server is updated too; in the live view, a click on an empty place closes the card and unmarks what it showed, and the name of a plugin lights up under the pointer.
- **Two programs no longer write the same file at the same moment.** The lock that makes them take turns (a judge's pile, a source's state, the list of what was brought in) could be taken from a program still at work when several of them waited together: now and then a write was lost, without a word. The one that takes over a lock left behind now does it alone, and only a lock that is really dead.
- **On Windows, a brain's folder open to other accounts is seen from a PowerShell 7 terminal too.** Claude Code started from PowerShell 7 made the reading of the folder's rights fail without a word, and the brain then said nobody else could write there. It now reads them whatever terminal Claude was started from.
- For those who work on the plugin: `node tests/run-all.mjs` plays every test side by side, each in a folder of its own, the journey of a brain cut into seven chapters (`tests/parcours/`); no test can start the tool of a real vault.
- **To update**: `/brain:update`, or download the new zip from https://hypervibe.fr/brain and upload it in the Claude app.

## 0.16.2 (2026-11-24)

- **Your brain keeps what your AI knows how to do.** `/brain:executive` moves your own skills and guards (hooks) into your brain, beside your notes: Claude Code still calls each skill by its /command, your AI may improve a skill but can never change a guard, and a second computer gets them all back.
- **Another AI plugged into your brain gets your skills.** Codex, Cursor, Claude Desktop or an online agent (through the cloud copy) receives them as prompts and through a `brain_skill` tool, translated for it, with your guards as rules to keep.
- **`/brain:start` builds the brain part after part**: a look for a brain you already have, the computer, the brain and its live view, its sources, the knowledge you already have (each block counted, its cost said first), your skills and guards, then its routines. It picks up where you stopped.
- **The live view shows your brain living**: notes light up as your AI reads and writes them, the sources and what each costs, a crown of what your AI knows how to do where a skill lights up when it is used, the activity of the day, and a Hypervibe design beside the Night one.
- **The Hypervibe design fits the design system to the last control**, and no hover moves anything: the checkboxes, choices, fields, menus, dialogs and tables are the design system's, and no panel of the map covers another, whatever the size of the window.
- **The catalogue and the directory**: what the brain must find again without thinking with it (posts, works, events) goes to a catalogue found by search, and a source sorts its items between notes and catalogue with you; the contacts directory keeps only real people.
- **The brain reads by itself during the day**, if you want: every half hour, a Claude in the background reads your finished conversations and the documents you changed, and writes what they teach, within a daily cap you set.
- **Faster and lighter answers**: searches usually answer in under a second, the brain's own background work reads notes short, and the plugin's locks run as one program.
- **The cloud copy answers as the computer does** and serves your skills too.
- **The plugin downloads and updates from hypervibe.fr**: `/brain:update` checks the fingerprint of the zip before installing anything; the releases of this repository carry the same zip.
- **The plugin is fully generic**: nothing of its author's life in its code, docs or tests, checked at each release.
- **To update**: `/brain:update`, or download the new zip from https://hypervibe.fr/brain and upload it in the Claude app.

## 0.6.1 (2026-10-22)

- **The cloud copy rides out a passing fault on Cloudflare's side**: when Cloudflare answers with a temporary error (502, 503, 504, or a network cut), the upload of your notes and vectors is tried again twice, after 5 and then 20 seconds, instead of failing the evening and sending an alert for nothing. Only what can safely be done twice is tried again; if the fault lasts, the alert goes as before and the next run sends what was kept back.
- To update: `/brain:update`, or upload the new zip in place of the previous one.

## 0.6.0 (2026-10-14)

- **The plugin is open source**: its repository, `flavien-ia/hypervibe-brain`, is public, and every version is published there as a release carrying the plugin as a zip.
- **`/brain:update` updates the plugin**: it reads the latest release, downloads the zip, checks it against the fingerprint GitHub computed when it was published, and swaps it in place, keeping the previous version aside. Installed from the repository, it runs Claude Code's own update commands instead. Either way, it then arms the evening save again so that it runs the new version.
- **The published zip is the plugin only**: the tests and the CI stay in the repository.
- To update: `/brain:update` (from 0.6.0 on), or upload the new zip in place of the previous one.

## 0.5.0 (2026-10-14)

- **The evening save warns you, even without a key**: when something fails, a notice appears on the computer (Windows, macOS, Linux), whether the alert email could leave or not. The alert is kept on the computer before it is sent, so `/brain:status` shows it even when the mail could not go.
- **A locked Hypervibe vault is asked for, not failed on**: if your keys live in the Hypervibe vault and it is locked at the time of the save, a notice and the vault's password window appear, with six minutes to open it. Otherwise the save goes on, and the alert says plainly that the vault was locked and that what needs it is taken up at the next run. A computer without a vault is never asked anything.
- **An alert the same evening** when a step or a source fails, by the letter's channel.
- **The work journal is shared by your computers**, one file per computer in git, with the titles of the Claude sessions; the reads of the brain by Claude too.
- **The weekly review catches up a missed evening**, follows every living source, and ends on three questions.
- **The Hypervibe vault serves the keys** of the letter, the alert and the cloud copy, for those who keep them there rather than in the brain's `.env`.
- **Windows**: the evening save catches up every 30 minutes when the computer was asleep, at local time.
- **Search**: a brain may keep folders out of search unless asked (a directory of contacts, for instance), on the computer and in the cloud copy alike.
- **Vectors** carry a note's type and domains with its title: search by meaning groups an idea with ideas, a person with people. The vectors are recomputed once, at the first evening.
- A source's own name for a note is kept whole, and its date fields are written bare.
- To install: upload this zip in place of the previous one.

## 0.4.0 (2026-10-03)

- **The plugin is now Hypervibe Brain, and its commands start with `brain`**: `/brain:start`, `/brain:create`, `/brain:capture`, `/brain:review`, `/brain:status`, `/brain:sources`, `/brain:ingest`, `/brain:contacts`, `/brain:viz`, and the `/brain:add-...` modules.
- A brain's own file is now `brain.json`, the settings of the computer live in `~/.hypervibe-brain`, and the variables of the scripts start with `HVBRAIN_`.
- **A setup made before is carried over by itself**: the settings folder and the brain's file are renamed the first time a script runs. Only the evening save has to be armed again (`/brain:start` says so and does it), which removes the task of before.
- To install: remove the previous plugin, then upload this zip.

## 0.3.1 (2026-10-01)

- **The documentation of every skill is in the plugin**: a `DOC.fr.md` and a `DOC.md` next to each `SKILL.md`, written for people who are not developers (when to use it, how it goes, what it creates, prerequisites, tips). The bench checks that every skill has both, with all their sections.
- The weekly review, when it runs by itself, only creates the seeds its living sources bring; the skill said "no note" in one place and the opposite in another.

## 0.3.0 (2026-10-01)

- **Architecture like Hypervibe's `/bootstrap`**: `create-brain` builds the core (decisions, creation, first notes, sources, Claude reading it everywhere), then proposes the modules by family, each a skill of its own that can also be added later.
- **The sources are the core**: `brain-sources` sets up the living sources (mail and calendar, watched folders, work with Claude) and lists the writings to bring in.
- **`add-backup`** gathers the GitHub copy and the cold copy (one, the other, or both); **`add-routines`** replaces `brain-routines`; **`add-embeddings`** sets up search by meaning.
- **Work with Claude**: the same event format as the sensors of the brain Hypervibe Brain grew from, and the week's commits read from each project's own history, without any global git hook.
- **`adopt.mjs`**: makes an existing brain (restored, cloned, or built before the plugin) the active one.
- **The format speaks the brain's language**: a French brain writes `titre`, `domaines`, `statut: graine`, `visibilite: prive`, `cree`, `touche`; everything it returns speaks those words. Read into one canonical shape inside the scripts.
- **The types belong to the brain**: listed in `brain.json` (type and folder), proposed at the creation from what the computer shows (`discover.mjs`: folder names and kinds of files, never a content) and validated with the person; `types.mjs add` adds one later. The types never promoted by the machine are the brain's choice too. A brain may declare paths of its vault that are not notes (`exclude`).
- Proof: the 3,048 notes of the brain Hypervibe Brain grew from pass the plugin's validation and indexing as they are, without a letter changed.
- **Steps** (`sources.mjs add --kind step --when before|after`): a brain's own programs that write no note (a mirror, a publication, a check), every evening or week, approved per computer like a source, their output kept as a report.
- **Finished records** (`--finished`): a source of posts, articles or talks given may write them already trusted and keep them up to date, only while nobody has touched the file since it wrote it. Any other source writes seeds. An item whose `source` is already a note's is that note, never a twin; a note may go into a subfolder of its type.
- **Promotion by usage**: what Claude reads through the tools is journaled on each computer (never in git), and a seed read rises like a seed linked by hand; links written by a program (`:auto` lines, or from types and folders declared as plumbing in `promotion`) do not count; every promotion is kept with its reason in `index/promotions.jsonl`.
- **Machine zones**: a source may keep a few lines up to date inside an existing note, even a validated one, only between the marks of a zone it declared (`--zones`), never a character outside. And a finished record may have no text; a thought without text is still refused.
- **A capture address** is offered among the sources: thoughts sent by email become seeds.
- **Contacts**: a source may place people in a tier (`setsTier`, kept as a floor), or a brain may leave the tiers entirely to its sources (`contacts.tiersFrom`).
- **A brain's own rules**: files any computer or only the runner commits (`ownership`, with `{computer}` for a per-computer journal), types or folders never promoted, and where the index and the vectors live (`index.db`, `index.embeddings`) when the brain already has files of its own there.
- Fixed: the evening launcher now passes its settings folder to its scripts; what a source just wrote is saved the same evening instead of waiting like a note being edited.
- **Your own sources**: each person defines, with Claude, the sources only they have (posts in a database, a reading list, an export...), kept in the brain under `sources/<name>/`. Read automatically by a small program (it only prints the notes; the plugin writes them, with every check, never twice the same) or done by Claude during the weekly review. A program runs only once approved on this computer, and again after any change. A failed run writes nothing and the next one starts from the last success. A source may refresh its own seeds, never a validated note. The evening save runs the ones that are due; the weekly report tells what each brought.
- One path to write a note (`notes.mjs`), for a capture and for a source.
- **The contacts directory** (`brain-contacts`, proposed at the creation): the people the person exchanges with, as data (`index/annuaire.json` in a French brain, `index/directory.json` in English, in git), filled from the mail through the person's own Claude connector and every week by the review, or by a source of their own. Three tiers by the brain's own thresholds; nobody rises without exchanges in both directions. A contact becomes a note only by the person's decision, its address kept in the source. A sixth MCP tool, `brain_contact`.
- Proof: the 4,649-contact directory of the brain Hypervibe Brain grew from is read, searched and rewritten by the plugin as it is.
- **The weekly letter** (in `add-routines`): the review, sent by email where the person reads, in the brain's language, with the structure of the letter of the brain Hypervibe Brain grew from (the week, the new seeds, the proposals, promotions and collisions, "Oh, by the way", the health), each item numbered so that the person answers in one sentence ("brain-review: remove seeds 3 and 8"). Sent by the person's own mail connector, to themselves, or by a Brevo or Resend key of theirs; always kept in `reviews/` for the answers to find its numbers. Rendered for Gmail and phones (inline styles, layout tables).
- **Two computers** (`add-second-computer`): the same brain on two computers, meeting on its private GitHub copy. One computer runs the brain (sources, vectors, directory, reviews, cold copy) and only it commits what it computes; the other reads and writes notes. Each computer commits and sends by itself only with the person's agreement on that computer. The synchronisation carries the rules of the brain Hypervibe Brain grew from: the overlap check before taking anything, taking without touching the index of other sessions (a fast-forward, or a stash given back with `--index`, never dropped), no conflict ever resolved alone, never a forced push. A capture is sent at once; every evening, each computer saves then synchronises.
- **The cloud copy** (`add-cloud`): the brain readable by online agents, READ ONLY, on the person's own Cloudflare account: a D1 database and an R2 bucket created in the EU jurisdiction, updated by difference every evening, and a Worker serving the same six tools behind a door with one token per consumer (the Worker only knows their prints; with no token, everyone gets 401). Two rights, closed at creation: the content of private notes (copied to the cloud only if the person chose it) and the email addresses. Everything through `wrangler` and the person's own login: no Cloudflare key kept. A token's value never goes through the conversation. No dependency: the Worker speaks MCP by hand.
- **One engine, not two**: the calculations (full-text query, excerpts, proximity by meaning, directory search), the note vocabulary and the tools' descriptions live in `pure.mjs` and `tools.mjs`, run by the computer AND copied next to the Worker. `tests/banc-cloud.mjs` (38 checks, a fake wrangler, the real Worker run in Node) proves the answers are the same, tool by tool.
- Fixed: the contacts directory could not be written in a brand new brain (no `index/` folder yet); notes of the same day now come in a stable order in the timeline.
- Checked on a real Cloudflare account (setup, sync, deploy, `verify` 9 of 9, then everything deleted), which fixed three things the fake could not show: a read from the cloud database now goes as a command (an import from a file only ever answers with statistics, never with rows); the warning a file import always prints is no longer taken for an error; and `verify` waits for a new version to reach every Cloudflare server (up to a minute and a half) instead of failing on its first seconds. The bench's fake wrangler now behaves like the real one on all three points.
- `computers.mjs` (runner, agreement, clone) and a second bench, `tests/banc-sync.mjs` (27 checks, two fake computers and a local GitHub), run by the CI on Windows, macOS and Linux.
- Test bench: 173 checks.

## 0.2.0 (2026-09-30)

- **Components**, chosen at the start of `create-brain` with what each one implies: search by meaning, online backup, evening save, weekly review, work journal (a hook of the plugin, nothing written into Claude's settings), mail and calendar (through the person's own Claude connectors), watched folders, cold copy (a weekly, verified git bundle).
- **`brain-viz`**: a map of the brain as a page on the computer; with Hypervibe, a private web app fed every evening.
- **The person's language**: the brain's documents, the weekly report, the history and the scheduled task are in French or English, from the computer's settings.
- **macOS and Linux**: synced folders as they are really named, a full PATH for the evening save, a check that Claude reaches the brain's server.
- The automatic tasks are proposed at the end of `create-brain`, in plain words.
- macOS audit applied: a node path that survives `brew upgrade`, catch-up at login after a shutdown (and at boot on Linux), never two saves at once, launchd really checked, the Mac's language read from its settings, iCloud Desktop and Documents refused, Node and git installed by the person on a Mac, FTS5 checked.
- Test bench: 101 checks, run on Windows, macOS and Linux by the CI.

## 0.1.0 (2026-09-30)

First version.

- Seven skills: `start`, `create-brain`, `brain`, `brain-ingest`, `brain-review`, `brain-status`, `brain-routines`.
- MCP server with five read-only tools (`brain_search`, `brain_get`, `brain_neighbors`, `brain_timeline`, `brain_stats`) and session instructions.
- Evening save armed in the computer's own scheduler (Windows, macOS, Linux); weekly review as a Claude scheduled task.
- Zero dependency: SQLite from Node, MCP protocol spoken by hand.
- Test bench: 63 checks, offline.
