const main = document.querySelector('main')
const overview = document.querySelector('#overview')
let state = readData()
let topic = state.topic
let skill = state.skill
const dateLabel = value => new Date(value + 'T12:00:00').toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric'
})

// Insert free-text values only as text nodes after building each screen.
let values = []
function value(content) {
  return '<span data-text="' + (values.push(content) - 1) + '"></span>'
}

function show(content, step = 0, keepPosition = false) {
  const steps = ['Choose topic', 'Find mentor', 'Set goal']
  const progress = steps.map((label, i) => `
    <li class="${i + 1 <= step ? 'active' : ''}" ${i + 1 === step ? 'aria-current="step"' : ''}>
      <b>${i + 1 < step ? '✓' : i + 1}</b> ${label}
    </li>`).join('')
  main.innerHTML = (step ? '<ol>' + progress + '</ol>' : '') + content +
    (step === 3 && state.history.length ? '<article class="single"><h2>Finished goals</h2>' + archives() + '</article>' : '')
  main.querySelectorAll('[data-text]').forEach(node => node.textContent = values[node.dataset.text])
  values = []
  document.querySelector('#resume').hidden = !state.goal || !!state.sample
  document.querySelector('#reset').hidden = !!state.sample || state.mentor === null
  document.querySelector('#notice').innerHTML = (storageError ? 'Browser storage unavailable. Changes may be lost on reload.' : '') +
    (state.sample ? '<span>Demo · Simulated progress</span><button onclick="startDemo()">Restart demo</button><button onclick="welcome()">Exit demo</button>' :
      state.legacySample ? 'Previously saved sample · Simulated progress' : '')
  if (!keepPosition) {
    main.focus({preventScroll: true})
    window.scrollTo(0, 0)
  }
}

function home() {
  if (state.goal) dashboard()
  else if (state.mentor !== null) goalForm()
  else choose()
}

function resetEntries() {
  if (!confirm('Erase your goals, sessions and ratings in this browser?')) return
  state = initialData()
  topic = state.topic
  skill = state.skill
  save()
  welcome()
}

function startDemo() {
  history.replaceState(null, '', '#demo')
  state = sampleData()
  save()
  home()
}

function welcome() {
  if (state.sample) {
    history.replaceState(null, '', location.pathname + location.search)
    state = readData()
  }
  topic = state.topic
  skill = state.skill
  show(`<section class="hero">
    <div><div class="eyebrow">Youth mentoring programme</div>
    <h1>Turn advice into<br><em>real progress.</em></h1>
    <p>Find a mentor, set a personal goal and follow up on your next step, one check-in at a time.</p>
    <div class="actions"><button class="primary" onclick="home()">${state.mentor === null ? 'Get started' : 'Continue my plan'} <span>→</span></button>
    <button onclick="startDemo()"><svg width="19" height="19" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 6L14 10L8 14Z" fill="currentColor"/></svg>Try demo</button></div></div>
    <img src="mentoring.png" alt="A mentor and student planning a goal together">
  </section>
  <section class="how"><h2>How it works</h2>
    <div class="process">
    <div><img src="art.svg#t2" alt=""><div><h3>Find a mentor</h3><p>Choose a skill and see who can help you practise it.</p></div></div>
    <div><img src="art.svg#t0" alt=""><div><h3>Make a plan</h3><p>Break your goal into small tasks and set a check-in date.</p></div></div>
    <div><img src="art.svg#t3" alt=""><div><h3>Review progress</h3><p>Track what you’ve done and decide what to try next.</p></div></div>
    </div>
  </section>`)
}

function choose(keep = false) {
  show(`<h1>What would you like to work on?</h1>
    <p class="lead">Choose a topic and a skill to find a mentor who can help.</p>
    <section class="topics" aria-label="Topics">
    ${topics.map(([name], i) => `
      <button aria-pressed="${topic === i}" onclick="selectTopic(${i})">
        <i></i><img src="art.svg#t${i}" alt="">${name}
      </button>`).join('')}
    </section>
    ${topic === 4 ? '<p class="callout">Mentoring is not counselling. Ask student services for your college counsellor or call Tele-MANAS in India at <a href="tel:14416">14416</a>.</p>' : ''}
    <section class="skills">
      <h2>Which skill would you like to practise?</h2>
      <div class="chips">${topics[topic].slice(1).map((name, i) => `
        <button aria-pressed="${name === skill}" onclick="selectSkill(${i + 1})">${name}</button>`).join('')}
      </div>
    </section>
    <button class="primary" onclick="findMentors()">Find my mentor <span>→</span></button>`, 1, keep)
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
  const matches = mentors.filter(m => m.areas.includes(topic))
    .sort((a, b) => Number(b.skills.includes(skill)) - Number(a.skills.includes(skill)))
  show(`<h1>Choose your mentor</h1><p class="lead">Fictional mentors for ${topics[topic][0].toLowerCase()}</p>
    <div class="matches">${matches.map(m => `
    <article><strong class="avatar">${m.name.split(' ').map(s => s[0]).join('')}</strong>
    <h2>${m.name}</h2><small>${m.skills.includes(skill) ? skill + ' · Skill match' : topics[topic][0] + ' · Topic match'}</small>
    <p>${m.intro}</p><button onclick="pick(${m.id})">Choose ${m.name.split(' ')[0]}</button></article>`).join('') ||
    '<p>No mentors available. Try another topic.</p>'}</div>
    <button onclick="choose()">← Change topic</button>`, 2)
}

function pick(id) {
  Object.assign(state, {topic, skill, mentor:id})
  save()
  goalForm()
}

function form(title, fields, button, submit, step = 0) {
  show(`<h1>${title}</h1><form>${fields}
    <div class="row"><button type="button" onclick="${step ? 'findMentors()' : 'home()'}">← Back</button>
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

function rating() {
  return `<fieldset><legend>How confident do you feel about ${state.skill.toLowerCase()}?</legend>
    <div class="chips">${[1,2,3,4,5].map(n => `<label><input type="radio" name="score" required value="${n}">${n}</label>`).join('')}</div>
    <small>1 = Just starting out · 5 = Very confident</small></fieldset>`
}

function goalForm() {
  topic = state.topic
  skill = state.skill
  form('Set your goal', `<p>${skill} with ${mentors[state.mentor].name}</p>
    <label>My goal<input required name="title" maxlength="120" placeholder="What would you like to achieve?"></label>
    <label>Target date<input type="date" name="target" min="${localDate()}" required></label>
    <label>Tasks</label><div id="tasks"></div>
    <button type="button" id="add" onclick="addTask()">+ Add task</button>
    ${rating()}`, 'Save goal', data => {
      const tasks = Object.keys(data).filter(k => k.startsWith('task') && data[k])
        .map(k => ({label:data[k], done:false}))
      state.goal = {title:data.title, target:data.target, tasks, sessions:[],
        ratings:[{score:data.score, date:localDate()}]}
    }, 3)
  addTask()
}

function addTask() {
  const list = main.querySelector('#tasks')
  const number = list.children.length + 1
  const input = document.createElement('input')
  input.name = 'task' + number
  input.placeholder = 'Task ' + number
  input.setAttribute('aria-label', input.placeholder)
  input.required = number === 1
  input.maxLength = 120
  list.append(input)
  main.querySelector('#add').hidden = number >= 5
  if (number > 1) input.focus()
}

function logSession() {
  const previous = state.goal.sessions.at(-1)
  form('Log a session', `<label>Session date<input type="date" required name="date" min="${previous?.date || ''}" max="${localDate()}" value="${localDate()}"></label>
    <label>Mentor advice<textarea name="advice" required maxlength="500"></textarea></label>
    <label>Next action<input name="action" required maxlength="180"></label>
    <label>Next check-in<input name="next" type="date" required min="${localDate()}" value="${localDate(7)}"></label>`,
    'Save session', data => state.goal.sessions.push(data))
  const fields = main.querySelector('form').elements
  fields.date.oninput = () => fields.next.min = fields.date.value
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
  return goal.sessions.slice().reverse().map(s => `<section class="entry">
    <strong>${dateLabel(s.date)}</strong><p>${value(s.advice)}</p>
    Action · ${value(s.action)} <small>Check-in · ${dateLabel(s.next)}</small>
    ${s.result ? `<p><strong>${s.result}</strong> · ${value(s.note)}</p>` : ''}</section>`).join('')
}

function archives() {
  return state.history.map(old => `<details><summary>Finished · ${value(old.title)}</summary>
    <p>${old.skill} with ${old.mentor}</p>
    <p>Confidence · First ${old.ratings[0].score}/5 · Latest ${old.ratings.at(-1).score}/5</p>
    ${old.tasks.map(task => `<p>✓ ${value(task.label)}</p>`).join('')}
    ${historyFor(old)}</details>`).join('')
}

function finishGoal() {
  state.history.unshift({...state.goal, mentor:mentors[state.mentor].name, skill:state.skill})
  state.goal = null
  save()
  home()
}

function dashboard(keep = false) {
  const goal = state.goal
  const last = goal.sessions.at(-1)
  const pending = last && !last.result
  const done = goal.tasks.filter(task => task.done).length
  const percent = Math.round(done / goal.tasks.length * 100)
  const challenge = state.challenge?.week === monday() && state.challenge
  const today = localDate()
  show(`<h1>My progress</h1><p class="lead">${state.skill} with ${mentors[state.mentor].name}</p>
    <div class="grid"><article><h2>${value(goal.title)}</h2>
    <p>Target · ${dateLabel(goal.target)}</p>
    <strong>${done} of ${goal.tasks.length} tasks completed (${percent}%)</strong>
    <progress value="${percent}" max="100"></progress>
    ${goal.tasks.map((task,i) => `<label class="check"><input type="checkbox" ${task.done ? 'checked' : ''} onchange="toggleTask(${i})">${value(task.label)}</label>`).join('')}
    ${percent === 100 ? pending ? '<p>Review your last action to finish this goal.</p>' : '<button onclick="finishGoal()">Finish goal</button>' : ''}
    </article><article class="next"><h2>${pending ? 'Next action' : 'Mentoring session'}</h2>
    ${pending ? `<p>${value(last.action)}</p><strong>Check-in ${last.next < today ? 'overdue' : last.next === today ? 'due today' : ''} · ${dateLabel(last.next)}</strong>
    <button class="primary" onclick="review()">Review last action</button>` :
    '<p>Record your mentor’s advice and decide what to try next.</p><button class="primary" onclick="logSession()">Log a session</button>'}</article>
    <article><h2>Weekly challenge</h2>${challenge ? `<label class="check"><input type="checkbox" onchange="toggleChallenge()" ${challenge.done ? 'checked' : ''}>${value(challenge.text)}</label>` :
    '<button onclick="challengeForm()">+ Set challenge</button>'}</article>
    <article><h2>${state.skill}</h2><p>Confidence · First ${goal.ratings[0].score}/5 · Latest ${goal.ratings.at(-1).score}/5</p>
    <div class="scores" aria-hidden="true">${[1,2,3,4,5].map(n => `<i class="${n <= goal.ratings.at(-1).score ? 'filled' : ''}"></i>`).join('')}</div>
    <button onclick="skills()">View ratings</button></article>
    <article class="wide"><h2>Session history</h2>${historyFor(goal) || '<p>Your saved sessions will appear here.</p>'}
    ${archives()}</article></div>`, 0, keep)
}

if (location.hash === '#home') {
  history.replaceState(null, '', location.pathname + location.search)
  welcome()
}
else if (state.sample || state.mentor !== null) home()
else welcome()
