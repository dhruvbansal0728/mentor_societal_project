const topics = [
  ['Study habits', 'Time management', 'Exam preparation', 'Note-taking'],
  ['Career choices', 'Interview skills', 'Career exploration', 'CV writing'],
  ['Communication', 'Public speaking', 'Active listening', 'Teamwork'],
  ['Confidence', 'Self-expression', 'Decision making', 'Public speaking'],
  ['Wellbeing', 'Healthy routines', 'Taking breaks', 'Setting boundaries']
]

const mentors = [
  ['Aditi Rao', 'I help students plan a realistic revision week and organise their notes.', [0, 4], ['Time management', 'Note-taking', 'Taking breaks']],
  ['Kabir Shah', 'We can explore career paths and practise making decisions together.', [1, 3], ['Career exploration', 'Decision making']],
  ['Meera Nair', 'I run practice interviews and help students tell their story on a CV.', [1, 2], ['Interview skills', 'CV writing', 'Public speaking']],
  ['Arjun Das', 'I coach student teams on speaking up and listening to each other.', [2, 3], ['Active listening', 'Teamwork', 'Self-expression']],
  ['Zoya Khan', 'I help students build daily routines and protect time for rest.', [4, 3], ['Healthy routines', 'Setting boundaries', 'Public speaking']],
  ['Dev Patel', 'I help students explain tricky concepts and practise for exams.', [0, 2], ['Exam preparation', 'Public speaking']]
].map(([name, intro, areas, skills], id) => ({id, name, intro, areas, skills}))

if (typeof module !== 'undefined') module.exports = {topics, mentors}
