const main = document.querySelector('main')
const overview = document.querySelector('#overview')
let state, topic, skill
const dateLabel = value => new Date(value + 'T12:00:00').toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric'
})

// Insert free-text values only as text nodes after building each screen.
let values = []
function value(content) {
  return '<span data-text="' + (values.push(content) - 1) + '"></span>'
}

function show(content, step = 0, keepPosition = false) {
  document.querySelector('.connection-panel')?.close()
  const steps = ['Choose topic', 'Find mentor', 'Set goal']
  const progress = steps.map((label, i) => `
    <li class="${i + 1 <= step ? 'active' : ''}" ${i + 1 === step ? 'aria-current="step"' : ''}>
      <b>${i + 1 < step ? '✓' : i + 1}</b> ${label}
    </li>`).join('')
  main.innerHTML = (step ? '<ol>' + progress + '</ol>' : '') + content +
    (step === 3 && state.history.length ? '<article class="single"><h2>Finished goals</h2>' + archives() + '</article>' : '')
  main.querySelectorAll('[data-text]').forEach(node => node.textContent = values[node.dataset.text])
  values = []
  const landingPage = !!main.querySelector('.hero')
  document.querySelector('#demo').hidden = !landingPage
  document.querySelector('nav .portal-link').hidden = landingPage
  document.querySelector('#resume').hidden = landingPage || !state.goal || !!state.sample
  document.querySelector('#reset').hidden = landingPage || !!state.sample || state.mentor === null
  document.querySelector('#notice').innerHTML = (storageError ? 'Browser storage unavailable. Changes may be lost on reload.' : '') +
    (state.sample ? '<span>Demo · Simulated progress</span><button onclick="startDemo()">Restart demo</button><button onclick="welcome()">Exit demo</button>' :
      state.legacySample ? 'Previously saved sample · Simulated progress' : '')
  if (!keepPosition) {
    main.focus({preventScroll: true})
    window.scrollTo(0, 0)
  }
}

function planScreen() {
  if (state.goal) return 'dashboard'
  return state.mentor === null ? 'choose' : 'goal'
}

// Navigation entries describe views only. Each view reads the current plan.
const screens = {
  welcome: landing, choose, mentors: findMentors, goal: goalForm,
  dashboard, editGoal: goalForm, session: logSession, review, skills,
  challenge: challengeForm, summary: sessionSummary, guide: mentorGuide
}

// Discard stale topic choices and session indices when a plan is cleared or reordered.
let planRevision = performance.timeOrigin

function navigate(screen, index, replace = false) {
  const replacing = replace || main.querySelector('form') || history.state?.screen === screen
  const from = replacing ? history.state?.from : history.state?.screen
  const route = {screen, index, topic, skill, planRevision, from}
  const hash = state.sample ? '#demo' : screen === 'welcome' ? '' : '#student'
  const url = location.pathname + location.search + hash
  // Leaving a form consumes it, including when using the header or Cancel.
  if (replacing) {
    history.replaceState(route, '', url)
  } else {
    history.pushState(route, '', url)
  }
  screens[screen](index)
}

function availableScreen(route) {
  if (location.hash === '#home') return 'welcome'
  if (!route) return state.sample || location.hash === '#student' ? planScreen() : 'welcome'
  const {screen, index} = route
  if (screen === 'guide') return screen
  if (state.mentor === null && route.planRevision !== planRevision) return 'welcome'
  if (screen === 'welcome' || screen === 'mentors') return screen
  if (screen === 'choose' && !state.goal) return screen
  if (!state.goal || screen === 'goal' || screen === 'choose') return planScreen()
  const last = state.goal.sessions.at(-1)
  if (screen === 'summary' && !last) return 'dashboard'
  if (screen === 'session' && index === undefined && last && !last.result) return 'dashboard'
  if (screen === 'review' && (!last || last.result)) return 'dashboard'
  if (screen === 'session' && index !== undefined &&
      (route.planRevision !== planRevision || !state.goal.sessions[index])) return 'dashboard'
  return screen
}

function restoreScreen(event) {
  overview.close()
  state = readData()
  const route = event?.state
  const screen = availableScreen(route)
  topic = state.topic
  skill = state.skill
  if (!state.goal && route?.planRevision === planRevision && (screen === 'choose' || screen === 'mentors')) {
    topic = route?.topic ?? topic
    skill = route?.skill ?? skill
  }
  navigate(screen, screen === 'session' ? route.index : undefined, true)
  if (draft && draft.route.screen === screen && draft.route.index === route?.index &&
      draft.route.planRevision === planRevision && draft.demo === !!state.sample) {
    const form = main.querySelector('form')
    if (draft.tasks) {
      form.querySelector('#tasks').replaceWith(draft.tasks)
      updateTaskRows()
    }
    for (const [name, text] of draft.fields) {
      const field = form.elements.namedItem(name)
      if (!field) continue
      field.value = text
      if (field instanceof HTMLElement) field.dispatchEvent(new Event('input', {bubbles:true}))
    }
  }
  if (screen !== 'guide') draft = null
}

window.addEventListener('popstate', restoreScreen)
history.scrollRestoration = 'manual'

function home() {
  if (history.state?.from === planScreen()) history.back()
  else navigate(planScreen())
}

async function resetEntries() {
  if (state.sample || !confirm('Erase your local plan and close any active mentor connection?')) return
  if (activeConnection()) {
    try {
      const current = await connect('current', {})
      if (current.id) await connect('status', {id:current.id, status:'closed'})
      forgetClassroom(state.connection)
    } catch (error) {
      alert(error.message)
      return
    }
  }
  planRevision++
  state = initialData()
  topic = state.topic
  skill = state.skill
  save()
  navigate('welcome', undefined, true)
}

function startDemo() {
  const restart = state.sample
  planRevision++
  state = sampleData()
  topic = state.topic
  skill = state.skill
  save()
  if (restart && history.state?.from === 'dashboard') {
    history.back()
    return
  }
  navigate('dashboard', undefined, restart)
}

function welcome() {
  if (history.state?.from === 'welcome') {
    history.back()
    return
  }
  if (state.sample) {
    state = readData(false)
    // A personal plan must never navigate back into a demo dashboard.
    history.replaceState(null, '')
  }
  topic = state.topic
  skill = state.skill
  navigate('welcome')
}

function landing() {
  show(`<section class="hero">
    <div><div class="eyebrow">Youth mentoring programme</div>
    <h1>Turn advice into<br><em>real progress.</em></h1>
    <p>Find a mentor, set a personal goal and follow up on your next step, one check-in at a time.</p>
    <div class="actions role-actions">
      <button class="primary" onclick="home()">Log in as student <span aria-hidden="true">→</span></button>
      <a href="mentor.html" target="_blank" rel="noopener">Log in as mentor <span aria-hidden="true">↗</span></a>
    </div></div>
    <img src="mentoring.webp" alt="A mentor and student planning a goal together">
  </section>
  <section class="how"><h2>How it works</h2>
    <div class="process">
    <div><img src="art.svg#t2" alt=""><div><h3>Find a mentor</h3><p>Choose a skill and send a request. Start chatting when a mentor accepts.</p></div></div>
    <div><img src="art.svg#t0" alt=""><div><h3>Make a plan</h3><p>Break your goal into small tasks and set a check-in date.</p></div></div>
    <div><img src="art.svg#t3" alt=""><div><h3>Review progress</h3><p>Track what you’ve done and decide what to try next.</p></div></div>
    </div>
  </section>`)
}

function choose(keep = false) {
  if (keep) history.replaceState({...history.state, topic, skill}, '')
  show(`<h1>What would you like to work on?</h1>
    <p class="lead">Choose a topic and a skill to find a mentor who can help.</p>
    <section class="topics" aria-label="Topics">
    ${topics.map(([name], i) => `
      <button aria-pressed="${topic === i}" onclick="selectTopic(${i})">
        <i aria-hidden="true"></i><img src="art.svg#t${i}" alt="">${name}
      </button>`).join('')}
    </section>
    ${topic === 4 ? '<p class="callout">Mentoring is not counselling. Ask student services for your college counsellor or call Tele-MANAS in India at <a href="tel:14416">14416</a>.</p>' : ''}
    <section class="skills">
      <h2>Which skill would you like to practise?</h2>
      <div class="chips">${topics[topic].slice(1).map((name, i) => `
        <button aria-label="${name}" aria-pressed="${name === skill}" onclick="selectSkill(${i + 1})">${name}</button>`).join('')}
      </div>
    </section>
    <button class="primary" onclick="navigate('mentors')">Find my mentor <span>→</span></button>`, 1, keep)
}

function selectTopic(index) {
  topic = index
  skill = topics[index][1]
  choose(true)
  main.querySelectorAll('.topics button')[index].focus({preventScroll:true})
}

function selectSkill(index) {
  skill = topics[topic][index]
  choose(true)
  main.querySelectorAll('.chips button')[index - 1].focus({preventScroll:true})
}

function findMentors() {
  if (state.goal || activeConnection()) {
    topic = state.topic
    skill = state.skill
  }
  const matches = mentors.filter(m => m.areas.includes(topic))
    .sort((a, b) => Number(b.skills.includes(skill)) - Number(a.skills.includes(skill)))
  show(`<h1>Choose your mentor</h1><p class="lead">${topics[topic][0]} · ${skill}</p>
    ${state.sample ? '' : '<section id="directory" aria-live="polite">Checking for available mentors…</section>'}
    <section id="practice">
    ${state.sample ? '<h2>Practice profiles</h2>' : `<h2>Classroom mentors</h2>
      <p id="classroom-help">Choosing a name sends a request to that classroom inbox. A classmate can play the mentor.</p>
      <label class="student-name">Your display name (optional)<input maxlength="40" placeholder="Classroom student"></label>
      <p id="classroom-error" role="alert"></p>`}
    <div class="matches">${matches.map(m => `
    <article><strong class="avatar">${m.name.split(' ').map(s => s[0]).join('')}</strong>
    <h2>${m.name}</h2><small>${m.skills.includes(skill) ? skill + ' · Skill match' : topics[topic][0] + ' · Topic match'}</small>
    <p>${m.intro}</p>
    <button onclick="chooseClassroom(${m.id})">Choose ${m.name.split(' ')[0]}</button></article>`).join('') ||
    '<p>No mentors available. Try another topic.</p>'}</div></section>
    ${state.goal || activeConnection() ? '<button onclick="home()">← My plan</button>' :
      `<button onclick="navigate('choose')">← Change topic</button>`}`, state.goal ? 0 : 2)
  if (!state.sample) loadDirectory()
}

function pick(id) {
  if (activeConnection()) return
  delete state.connection
  Object.assign(state, {topic, skill, mentor:id})
  save()
  home()
}

function form(title, fields, button, submit, step = 0) {
  show(`<h1>${title}</h1><form>${fields}
    <div class="row"><button type="button" onclick="${step ? "backToMentors()" : 'home()'}">← Back</button>
    <button class="primary">${button}</button></div></form>`, step)
  const element = main.querySelector('form')
  element.onsubmit = event => {
    event.preventDefault()
    const entries = new FormData(element)
    for (const [name, text] of entries) entries.set(name, text.trim())
    submit(Object.fromEntries(entries))
    save()
    home()
  }
  element.oninput = event => {
    const input = event.target
    input.setCustomValidity(input.required && input.value && !input.value.trim() ? 'Enter some text.' : '')
  }
}

function backToMentors() {
  if (history.state?.from === 'mentors') history.back()
  else navigate('mentors')
}

function rating() {
  return `<fieldset><legend>How confident do you feel about ${state.skill.toLowerCase()}?</legend>
    <div class="chips">${[1,2,3,4,5].map(n => `<label><input type="radio" name="score" required value="${n}">${n}</label>`).join('')}</div>
    <small>1 = Just starting out · 5 = Very confident</small></fieldset>`
}

function goalForm() {
  topic = state.topic
  skill = state.skill
  const goal = state.goal
  const today = localDate()
  form(goal ? 'Edit goal' : 'Set your goal', `<p>${skill}${state.connection ? '' : ' · ' + value(mentorLabel())}</p>
    <label>My goal<input required name="title" maxlength="120" placeholder="What would you like to achieve?"></label>
    <label>Target date<input type="date" name="target" required></label>
    <label>Tasks</label><div id="tasks"></div>
    <button type="button" id="add" onclick="addTask()">+ Add task</button>
    ${goal ? '' : rating()}`, 'Save goal', data => {
      const tasks = Array.from(main.querySelectorAll('#tasks input'), input => {
        const original = goal?.tasks[input.dataset.original]
        const label = input.value.trim()
        return {label, done:original?.label === label && original.done}
      }).filter(task => task.label)
      const updated = {title:data.title, target:data.target, tasks}
      if (goal) Object.assign(goal, updated)
      else state.goal = {...updated, sessions:[], ratings:[{score:data.score, date:localDate()}]}
    }, goal ? 0 : 3)
  const fields = main.querySelector('form').elements
  if (goal) {
    fields.title.value = goal.title
    fields.target.value = goal.target
    goal.tasks.forEach((task, index) => addTask(task, index))
  } else {
    addTask()
  }
  function updateMinimum() {
    fields.target.min = fields.target.value === goal?.target ? goal.target : today
  }
  updateMinimum()
  fields.target.oninput = updateMinimum
  if (!goal && state.connection) showConnection(main.querySelector('form'))
}

function updateTaskRows() {
  const rows = main.querySelectorAll('#tasks .row')
  rows.forEach((row, index) => {
    const input = row.querySelector('input')
    input.name = 'task' + (index + 1)
    input.placeholder = 'Task ' + (index + 1)
    input.setAttribute('aria-label', input.placeholder)
    input.required = index === 0
    input.setCustomValidity(input.required && !input.value.trim() ? 'Enter a task.' : '')
    const remove = row.querySelector('button')
    remove.hidden = rows.length === 1
    remove.setAttribute('aria-label', 'Remove task ' + (index + 1))
  })
  main.querySelector('#add').hidden = rows.length >= 5
}

function addTask(task, index) {
  const list = main.querySelector('#tasks')
  if (list.children.length >= 5) return
  const row = document.createElement('div')
  row.className = 'row'
  const input = document.createElement('input')
  if (task) {
    input.value = task.label
    input.dataset.original = index
  }
  input.maxLength = 120
  const remove = document.createElement('button')
  remove.type = 'button'
  remove.textContent = 'Remove'
  remove.onclick = () => {
    row.remove()
    updateTaskRows()
  }
  row.append(input, remove)
  list.append(row)
  updateTaskRows()
  if (!task && list.children.length > 1) input.focus()
}

const prompts = `<ul class="prompts">
  <li>What do you want to improve?</li>
  <li>What can you do this week?</li>
  <li>When will you review it?</li>
</ul>`

let draft = null
function openGuide() {
  overview.close()
  const form = main.querySelector('form')
  if (form) {
    // Keep the form's history entry and hold its draft only in memory.
    draft = {route:history.state, demo:!!state.sample, fields:new FormData(form),
      tasks:form.querySelector('#tasks')}
    form.remove()
  }
  navigate('guide')
}

function mentorGuide() {
  show(`<h1>Mentor guide</h1><article id="guide" class="single">
    <h2>Before the session</h2>
    <p>Ask 10–15 students what they want help with and what makes advice hard to follow. With permission, count anonymous answers. Let students skip questions and use a fictional example based on the most common topic.</p>
    <h2>Run a 15-minute activity</h2>
    <h3>0–3 minutes · Introduce mentoring</h3>
    <p>Explain how a mentor helps someone choose a small action and review it later. Ask what practising for an interview might look like.</p>
    <h3>3–10 minutes · Practise in pairs</h3>
    <p>Take three minutes each to play the mentor. Ask these questions and spend the last minute comparing answers.</p>
    ${prompts}
    <p>Agree on one action and a date. Direct personal concerns to college support services.</p>
    <h3>10–15 minutes · Show the follow-up</h3>
    <p>Use Career choices, Interview skills and Meera. Plan a mock interview in three tasks. Draft an introduction, practise two answers and complete the interview.</p>
    <p>Rate confidence, log a 60-second introduction as the next action and tick the first task. Reload to show 33% progress. Simulate a week passing, review the action and log a second session.</p>
    <h2>Collect anonymous feedback</h2>
    <p>Invite five new volunteers to try the flow independently. With consent, ask them to rate “I know my next step” from 1 to 5 before and after. Count who completed the review without help, record difficult steps and choose one improvement. The target is four out of five.</p>
    <button onclick="history.back()">← Back</button>
  </article>`)
}

function logSession(index = state.goal.sessions.length) {
  const sessions = state.goal.sessions
  const session = sessions[index]
  form(session ? 'Edit session' : 'Log a session', `${prompts}
    <button type="button" onclick="openGuide()">Mentor guide</button>
    <label>Session date<input type="date" required name="date"></label>
    <label>Mentor advice<textarea name="advice" required maxlength="1000"></textarea></label>
    <label>Next action<input name="action" required maxlength="180"></label>
    <label>Next check-in<input name="next" type="date" required></label>`,
    'Save session', data => {
      if (session) Object.assign(session, data)
      else sessions.push({...data, mentor:mentorLabel()})
    })
  const fields = main.querySelector('form').elements
  fields.date.min = sessions[index - 1]?.date || ''
  fields.date.max = sessions[index + 1]?.date || localDate()
  fields.date.value = session?.date ?? localDate()
  fields.advice.value = session?.advice ?? ''
  fields.action.value = session?.action ?? ''
  fields.next.value = session?.next ?? localDate(7)
  fields.next.min = fields.date.value
  fields.date.oninput = () => fields.next.min = fields.date.value
}

function deleteSession(index) {
  if (!confirm('Delete this session and its review? Confidence ratings will stay the same.')) return
  state.goal.sessions.splice(index, 1)
  planRevision++
  save()
  dashboard(true)
}

function review() {
  const goal = state.goal
  const last = goal.sessions.at(-1)
  form('Review last action', `<h2>${value(last.action)}</h2><label>How did it go?
    <select required name="result"><option value="">Choose a result</option><option>Done</option><option>Partly</option><option>Not yet</option></select></label>
    <label>Review note<textarea required name="note" maxlength="500"></textarea></label>${rating()}`,
    'Save review', data => {
      last.result = data.result
      last.note = data.note
      goal.ratings.push({date:localDate(), score:data.score})
    })
}

function sessionSummary() {
  const {title, tasks, sessions} = state.goal
  const latest = sessions.at(-1)
  const reviewed = sessions.findLast(session => session.result)
  show(`<h1>Session summary</h1>
    <article class="single">
      <section id="summary">
        ${state.sample || state.legacySample ? '<strong>Simulated</strong>' : ''}
        <h2>${value(title)}</h2>
        <p>${value(latest.mentor || mentorLabel())} · ${dateLabel(latest.date)}</p>
        <h3>Tasks</h3>
        ${tasks.map(task => `<p>${task.done ? 'Done' : 'Open'} · ${value(task.label)}</p>`).join('')}
        <h3>Latest advice</h3><p>${value(latest.advice)}</p>
        <h3>Next action</h3><p>${value(latest.action)}</p>
        <p>Check-in · ${dateLabel(latest.next)}</p>
        <h3>Latest review</h3>
        ${reviewed ? `<p>${value(reviewed.action)}</p><p>${value(reviewed.result)} · ${value(reviewed.note)}</p>` :
          '<p>No action reviewed yet.</p>'}
      </section>
      <div class="actions">
        <button class="primary" onclick="shareSummary()">Share</button>
        <button onclick="window.print()">Print</button>
      </div>
      <p role="status" id="shareStatus"></p>
      <button onclick="home()">← My progress</button>
    </article>`)
}

async function shareSummary() {
  const text = main.querySelector('#summary').innerText
  const status = main.querySelector('#shareStatus')
  status.textContent = ''
  if (navigator.share) {
    try {
      await navigator.share({title:'MentorLink session summary', text})
      return
    } catch (error) {
      if (error.name === 'AbortError') return
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    status.textContent = 'Summary copied to clipboard.'
  } catch {
    status.textContent = 'Select the summary text above to copy it manually.'
  }
}

function calendarText(text) {
  return text.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n')
}

// Fold at 75 UTF-8 bytes without splitting a character.
function foldCalendarLine(line) {
  const encoder = new TextEncoder()
  let output = ''
  let size = 0
  for (const character of line) {
    const bytes = encoder.encode(character).length
    if (size + bytes > 75) {
      output += '\r\n '
      size = 1
    }
    output += character
    size += bytes
  }
  return output
}

function downloadCheckIn() {
  const session = state.goal.sessions.at(-1)
  if (!session || session.result) return
  const end = new Date(session.next + 'T12:00:00')
  end.setDate(end.getDate() + 1)
  const endDate = [end.getFullYear(), end.getMonth() + 1, end.getDate()]
    .map(part => String(part).padStart(2, '0')).join('')
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MentorLink//Check-in//EN',
    'BEGIN:VEVENT', 'UID:' + crypto.randomUUID() + '@mentorlink', 'DTSTAMP:' + stamp,
    'DTSTART;VALUE=DATE:' + session.next.replaceAll('-', ''), 'DTEND;VALUE=DATE:' + endDate,
    'SUMMARY:MentorLink check-in',
    'DESCRIPTION:' + calendarText(state.goal.title + '\n' + session.action),
    'END:VEVENT', 'END:VCALENDAR'
  ]
  const file = new Blob([lines.map(foldCalendarLine).join('\r\n') + '\r\n'],
    {type:'text/calendar;charset=utf-8'})
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'mentorlink-' + session.next + '.ics'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

function skills() {
  const ratings = state.goal.ratings
  show(`<h1>${state.skill}</h1><article class="single"><h2>Confidence ratings</h2>
    <p>First ${ratings[0].score}/5 · Latest ${ratings.at(-1).score}/5</p>
    ${ratings.map(r => `<p>${dateLabel(r.date)} <progress max="5" value="${r.score}"></progress> ${r.score}/5</p>`).join('')}
    <p>Update your rating when you review an action.</p><button onclick="home()">← My progress</button></article>`)
}

function toggleTask(index) {
  const task = state.goal.tasks[index]
  task.done = !task.done
  save()
  dashboard(true)
}

function challengeForm() {
  form('Weekly challenge', '<label>What will you try this week?<input required maxlength="150" name="text"></label>',
    'Save challenge', data => state.challenge = {text:data.text, week:monday(), done:false})
}

function toggleChallenge() {
  state.challenge.done = !state.challenge.done
  save()
  dashboard(true)
}

function historyFor(goal) {
  return goal.sessions.map((s, index) => `<section class="entry">
    <strong>${dateLabel(s.date)}</strong>${s.mentor ? ' · ' + value(s.mentor) : ''}<p>${value(s.advice)}</p>
    Action · ${value(s.action)} <small>Check-in · ${dateLabel(s.next)}</small>
    ${s.result ? `<p><strong>${value(s.result)}</strong> · ${value(s.note)}</p>` : ''}
    ${goal === state.goal ? `<div class="actions">
      <button onclick="navigate('session', ${index})">Edit session</button>
      <button class="delete" onclick="deleteSession(${index})">Delete session</button>
    </div>` : ''}</section>`).reverse().join('')
}

function archives() {
  return state.history.map(old => `<details><summary>Finished · ${value(old.title)}</summary>
    <p>${value(old.skill)} with ${value(old.mentor)}</p>
    <p>Confidence · First ${old.ratings[0].score}/5 · Latest ${old.ratings.at(-1).score}/5</p>
    ${old.tasks.map(task => `<p>✓ ${value(task.label)}</p>`).join('')}
    ${historyFor(old)}</details>`).join('')
}

function finishGoal() {
  planRevision++
  state.history.unshift({...state.goal, mentor:mentorLabel(), skill:state.skill})
  state.goal = null
  save()
  navigate('goal', undefined, true)
}

function dashboard(keep = false) {
  const goal = state.goal
  const last = goal.sessions.at(-1)
  const pending = last && !last.result
  const done = goal.tasks.filter(task => task.done).length
  const percent = Math.round(done / goal.tasks.length * 100)
  const challenge = state.challenge?.week === monday() && state.challenge
  const today = localDate()
  show(`<h1>My progress</h1><p class="lead">${topics[state.topic][0]} · ${state.skill}
    ${state.connection ? '' : ` · ${value(mentorLabel())} <button class="plain" onclick="navigate('mentors')">Change mentor</button>`}</p>
    <div class="grid"><article><h2>${value(goal.title)}</h2>
    <p>Target · ${dateLabel(goal.target)}${goal.target < today && done < goal.tasks.length ? '<strong class="overdue">Overdue</strong>' : ''}</p>
    <strong>${done} of ${goal.tasks.length} tasks completed (${percent}%)</strong>
    <progress value="${percent}" max="100"></progress>
    ${goal.tasks.map((task,i) => `<label class="check"><input type="checkbox" ${task.done ? 'checked' : ''} onchange="toggleTask(${i})">${value(task.label)}</label>`).join('')}
    <button class="plain" onclick="navigate('editGoal')">Edit goal</button>
    ${percent === 100 ? pending ? '<p>Review your last action to finish this goal.</p>' : '<button onclick="finishGoal()">Finish goal</button>' : ''}
    </article><article class="next"><h2>${pending ? 'Next action' : 'Mentoring session'}</h2>
    ${pending ? `<p>${value(last.action)}</p><strong>Check-in ${last.next < today ? 'overdue' : last.next === today ? 'due today' : ''} · ${dateLabel(last.next)}</strong>
    <button class="primary" onclick="navigate('review')">Review last action</button>
    <button onclick="downloadCheckIn()">Add check-in to calendar</button>` :
    `<p>Record your mentor’s advice and decide what to try next.</p><button class="primary" onclick="navigate('session')">Log a session</button>`}</article>
    <article><h2>Weekly challenge</h2>${challenge ? `<label class="check"><input type="checkbox" onchange="toggleChallenge()" ${challenge.done ? 'checked' : ''}>${value(challenge.text)}</label>` :
    `<button onclick="navigate('challenge')">+ Set challenge</button>`}</article>
    <article><h2>${state.skill}</h2><p>Confidence · First ${goal.ratings[0].score}/5 · Latest ${goal.ratings.at(-1).score}/5</p>
    <div class="scores" aria-hidden="true">${[1,2,3,4,5].map(n => `<i class="${n <= goal.ratings.at(-1).score ? 'filled' : ''}"></i>`).join('')}</div>
    <button onclick="navigate('skills')">View ratings</button></article>
    <article class="wide"><h2>Session history</h2>
    ${last ? `<button onclick="navigate('summary')">Session summary</button>` : ''}
    ${historyFor(goal) || '<p>Your saved sessions will appear here.</p>'}
    ${archives()}</article></div>`, 0, keep)
  if (!state.sample) showConnection(main.querySelector('.grid'))
}

restoreScreen()
