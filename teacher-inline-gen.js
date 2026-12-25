/* ZamBright Academy — Inline Teacher Lesson Plan & Scheme of Work Generator (lives inside app.html) */
(function () {
  'use strict';

  var bank = null;
  var loadingBank = false;
  var currentRows = [];
  var lastHtml = '';
  var lastKind = 'lesson';
  var lastData = null;
  var busy = false;
  var hookBusy = false;
  var chatBusy = false;
  var chatHistory = [];
  var chatCount = 0;
  var MAX_CHAT = 10;
  var seenHooks = [];

  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var obcBank = null, loadingObcBank = false;
  function loadBank() {
    if (bank) return Promise.resolve(bank);
    if (loadingBank) return loadingBank;
    loadingBank = fetch('curriculum-bank-v2.json?v=20261214b')
      .then(function (r) { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { bank = d; return d; })
      .catch(function (e) { loadingBank = false; throw e; });
    return loadingBank;
  }
  function loadObcBank() {
    if (obcBank) return Promise.resolve(obcBank);
    if (loadingObcBank) return loadingObcBank;
    loadingObcBank = fetch('obc-bank-2013.json?v=20261225p')
      .then(function (r) { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { obcBank = d; return d; })
      .catch(function () { loadingObcBank = false; return null; });
    return loadingObcBank;
  }

  function getCurriculum() {
    var obcBtn = $('plan-curr-obc');
    return obcBtn && obcBtn.getAttribute('aria-selected') === 'true' ? 'obc' : 'cbc';
  }

  function getFormNumber() {
    var raw = Number(($('plan-grade') && $('plan-grade').value) || 1);
    if (getCurriculum() === 'obc') {
      var subj = ($('plan-subject') && $('plan-subject').value) || '';
      if (getObcDoc(subj)) return raw >= 10 && raw <= 12 ? raw : 10;
    }
    if (raw === 10) return 2; // Fallback for OBC subjects not yet in obc-bank-2013.json
    if (raw === 11) return 3;
    if (raw === 12) return 4;
    return raw >= 1 && raw <= 6 ? raw : 1;
  }

  function getObcDoc(subject) {
    if (!obcBank || !Array.isArray(obcBank.documents)) return null;
    var s = String(subject || '').toLowerCase();
    var byId = function (id) { return obcBank.documents.find(function (d) { return d.id === id; }) || null; };
    if (s.indexOf('5124') !== -1 || s === 'science') return byId('obc-sci');
    if (s.indexOf('physics') !== -1) return byId('obc-phys');
    if (s.indexOf('chemistry') !== -1) return byId('obc-chem');
    if (s.indexOf('biology') !== -1) return byId('obc-bio');
    if (s.indexOf('additional') !== -1 || s.indexOf('mathematics ii') !== -1) return byId('obc-addmath');
    if (s.indexOf('math') !== -1) return byId('obc-math');
    if (s.indexOf('agric') !== -1) return byId('obc-agric');
    if (s.indexOf('braille') !== -1) return byId('obc-braille');
    if (s.indexOf('commerce') !== -1 || s.indexOf('accounts') !== -1) return byId('obc-comm');
    if (s.indexOf('design') !== -1 && s.indexOf('tech') !== -1) return byId('obc-dt');
    if (s.indexOf('geo') !== -1) return byId('obc-geo');
    if (s.indexOf('hist') !== -1) return byId('obc-hist');
    if (s.indexOf('music') !== -1) return byId('obc-music');
    if (s.indexOf('physical ed') !== -1) return byId('obc-pe');
    if (s.indexOf('2046') !== -1) return byId('obc-re2046');
    if (s.indexOf('religious') !== -1 || s.indexOf('2044') !== -1) return byId('obc-re2044');
    if (s.indexOf('civic') !== -1) return byId('obc-civic');
    if (s.indexOf('literature') !== -1) return byId('obc-lit');
    if (s.indexOf('art') !== -1) return byId('obc-art');
    if (s.indexOf('fashion') !== -1 || s.indexOf('fabrics') !== -1) return byId('obc-fashion');
    if (s.indexOf('food') !== -1 || s.indexOf('nutrition') !== -1) return byId('obc-food');
    if (s.indexOf('home management') !== -1 || s.indexOf('home economics') !== -1) return byId('obc-home');
    return obcBank.documents.find(function (d) { return d.subject.toLowerCase() === s; }) || null;
  }
  function getDoc(subject) {
    if (getCurriculum() === 'obc') {
      // Strict OBC/CBC separation: never silently fall back to CBC syllabuses in OBC mode.
      return getObcDoc(subject);
    }
    if (!bank || !Array.isArray(bank.documents)) return null;
    var s = String(subject || '').toLowerCase();
    return bank.documents.find(function (d) { return d.level === 'olevel' && d.subject.toLowerCase() === s; })
      || bank.documents.find(function (d) { return d.subject.toLowerCase() === s; })
      || null;
  }

  function isSchemeMode() {
    var t = $('plan-title') ? $('plan-title').textContent.toLowerCase() : '';
    return t.indexOf('scheme') !== -1;
  }

  function populateSelectors() {
    var box = $('tig-box');
    if (!box) return;
    var subj = ($('plan-subject') && $('plan-subject').value) || 'Physics';
    var formNum = getFormNumber();
    var schemeMode = isSchemeMode();
    $('tig-lesson-fields').hidden = schemeMode;
    $('tig-scheme-fields').hidden = !schemeMode;
    if ($('tig-hook-wrap')) $('tig-hook-wrap').hidden = schemeMode || getCurriculum() === 'obc';
    $('btn-plan-go').textContent = schemeMode ? 'Generate Scheme of Work' : 'Generate Lesson Plan';

    Promise.all([loadBank(), loadObcBank()]).then(function () {
      var curr = getCurriculum();
      var doc = getDoc(subj);
      var rawGrade = Number(($('plan-grade') && $('plan-grade').value) || 1);
      var isNativeObc = curr === 'obc' && doc && String(doc.id || '').indexOf('obc-') === 0;
      var targetLevel = isNativeObc ? (rawGrade >= 10 && rawGrade <= 12 ? rawGrade : 10) : formNum;
      var rows = doc ? doc.rows.filter(function (r) { return r.form === targetLevel && r.standard && r.activities && r.activities.length; }) : [];
      currentRows = rows;
      var statusEl = $('tig-bank-status');

      if (!rows.length) {
        statusEl.textContent = curr === 'obc'
          ? '2013 OBC outcomes for ' + subj + ' (Grade ' + targetLevel + ') are not extracted into the generator yet (only 3 legacy .doc files remain: English Language, French, Zambian Languages). You can download all 25 official 2013 OBC files on the Syllabuses page.'
          : 'No extracted syllabus entries found for ' + subj + ' (Form ' + formNum + ') yet. Try Physics Form 1, Chemistry Form 1–2, or another subject/form.';
        statusEl.style.color = '#92400e';
        $('tig-topic').innerHTML = '<option value="">No entries</option>';
        $('tig-subtopic').innerHTML = '<option value="">No entries</option>';
        $('tig-competence').innerHTML = '<option value="">No entries</option>';
        $('tig-activity').innerHTML = '<option value="">No entries</option>';
        $('tig-scheme-list').innerHTML = '<p style="font-size:13px;color:#5B6472;margin:6px 0">No entries available for this selection yet.</p>';
        return;
      }

      statusEl.textContent = isNativeObc
        ? rows.length + ' official 2013 OBC outcomes loaded for ' + doc.subject + ' — Grade ' + targetLevel + '.'
        : rows.length + ' official CDC entries loaded for ' + doc.subject + ' — Form ' + formNum + '.';
      statusEl.style.color = '#0E6B38';

      // Lesson Plan cascading selectors
      var topics = [];
      rows.forEach(function (r) {
        var label = (r.topicCode ? r.topicCode + ' — ' : '') + r.topic;
        if (!topics.some(function (t) { return t.key === r.topic; })) topics.push({ key: r.topic, label: label });
      });
      $('tig-topic').innerHTML = topics.map(function (t) { return '<option value="' + esc(t.key) + '">' + esc(t.label) + '</option>'; }).join('');
      fillSubtopics();

      // Scheme of Work checkboxes
      $('tig-scheme-list').innerHTML = rows.slice(0, 24).map(function (r, idx) {
        return '<label style="display:flex;align-items:flex-start;gap:8px;padding:7px 9px;border:1px solid #DCE3D8;border-radius:10px;background:#fff;font-size:13px;cursor:pointer">'
          + '<input type="checkbox" class="tig-sch-cb" value="' + esc(r.id) + '"' + (idx < 4 ? ' checked' : '') + ' style="margin-top:3px;accent-color:#0B2A5B">'
          + '<span><strong>' + esc(r.code) + '</strong> ' + esc(r.subtopic) + ' — ' + esc(r.competence) + '</span></label>';
      }).join('');
    }).catch(function () {
      $('tig-bank-status').textContent = 'Could not load curriculum bank. Check your connection and try again.';
    });
  }

  function fillSubtopics() {
    var topicVal = $('tig-topic').value;
    var filtered = currentRows.filter(function (r) { return r.topic === topicVal; });
    var subs = [];
    filtered.forEach(function (r) {
      if (!subs.some(function (s) { return s.key === r.subtopic; })) {
        subs.push({ key: r.subtopic, label: (r.subtopicCode ? r.subtopicCode + ' — ' : '') + r.subtopic });
      }
    });
    $('tig-subtopic').innerHTML = subs.map(function (s) { return '<option value="' + esc(s.key) + '">' + esc(s.label) + '</option>'; }).join('');
    fillCompetences();
  }

  function fillCompetences() {
    var topicVal = $('tig-topic').value;
    var subVal = $('tig-subtopic').value;
    var filtered = currentRows.filter(function (r) { return r.topic === topicVal && r.subtopic === subVal; });
    $('tig-competence').innerHTML = filtered.map(function (r) {
      return '<option value="' + esc(r.id) + '">' + esc(r.code + ' — ' + r.competence) + '</option>';
    }).join('');
    fillActivities();
  }

  function fillActivities() {
    var row = currentRows.find(function (r) { return r.id === $('tig-competence').value; });
    var acts = row && row.activities ? row.activities : [];
    $('tig-activity').innerHTML = acts.map(function (a, i) {
      return '<option value="' + i + '">' + esc(a.text) + '</option>';
    }).join('');
  }

  function extractHookVideoLink(text) {
    var s = String(text || '');
    var urlMatch = s.match(/https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=[^\s)"']+|youtu\.be\/[^\s)"']+|youtube\.com\/shorts\/[^\s)"']+)/i);
    if (urlMatch) return { url: urlMatch[0], label: 'Watch YouTube Hook ↗' };
    var searchMatch = s.match(/YouTube search:\s*["']([^"']{3,90})["']/i);
    if (searchMatch) return { url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(searchMatch[1]), label: 'Find Video on YouTube ↗' };
    return null;
  }

  function renderLessonHTML(d) {
    var p = d.plan, s = d.source, e = p.learningEnvironment || {}, r = p.rationale || {};
    var isOBC = d.curriculum === 'obc';
    var school = ($('tig-school').value || '').trim() || '________________';
    var teacher = ($('tig-teacher').value || '').trim() || '________________';
    var cls = ($('tig-class').value || '').trim() || ('Form ' + s.form);
    var date = ($('tig-date').value || '').trim() || '________';
    var time = ($('tig-time').value || '').trim() || '________';
    var dur = Number($('tig-duration').value) || 80;
    var eb = ($('tig-boys-enr').value || '').trim();
    var eg = ($('tig-girls-enr').value || '').trim();
    var pb = ($('tig-boys-pre').value || '').trim();
    var pg = ($('tig-girls-pre').value || '').trim();
    var et = (eb !== '' || eg !== '') ? String((Number(eb) || 0) + (Number(eg) || 0)) : '___';
    var pt = (pb !== '' || pg !== '') ? String((Number(pb) || 0) + (Number(pg) || 0)) : '___';
    var materials = Array.isArray(p.materials) ? p.materials.map(function (m) { return typeof m === 'string' ? m : m.item; }).join('; ') : '';
    var ratText = typeof r === 'string' ? r : '<strong>Content:</strong> ' + esc(r.content || '—') + ' · <strong>Value:</strong> ' + esc(r.value || '—') + ' · <strong>Method:</strong> ' + esc(r.method || '—') + ' · <strong>Position:</strong> ' + esc(r.position || '—');
    var vidLink = (!isOBC && p.hook) ? extractHookVideoLink(p.hook) : null;
    var techEnv = (vidLink && (!e.technological || /not used/i.test(e.technological))) ? "Short YouTube hook video played on teacher's phone, laptop, or projector" : (e.technological || 'Not used');
    var envParts = [];
    var isUsed = function (v) { return v && !/^\s*(not used|not applicable|none|n\/a|-)\b/i.test(String(v).trim()); };
    if (isUsed(e.natural)) envParts.push('<strong>Natural</strong> (' + esc(String(e.natural).trim()) + ')');
    if (isUsed(e.artificial)) envParts.push('<strong>Artificial</strong> (' + esc(String(e.artificial).trim()) + ')');
    if (isUsed(techEnv)) envParts.push('<strong>Technological</strong> (' + esc(String(techEnv).trim()) + ')');
    var envText = envParts.length ? envParts.join(' / ') : '<strong>Artificial</strong>';
    var notesHtml = (p.teachingNotes || []).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('');
    var tipsHtml = (!isOBC && Array.isArray(p.teacherTips) && p.teacherTips.length)
      ? '<div style="margin:10px 0 12px;padding:9px 12px;border-left:4px solid #C89B00;background:#FFFBEB;border-radius:6px;font-size:13px">'
        + '<strong style="color:#78350F">Content Tips (For Teacher Only — Not Chalkboard Notes):</strong>'
        + '<ul style="margin:4px 0 0;padding-left:18px;color:#451A03">'
        + p.teacherTips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('')
        + '</ul></div>'
      : '';
    var introHookHtml = (!isOBC && p.hook && !/^not applicable/i.test(p.hook))
      ? '<div style="margin:0 0 8px;padding:7px 9px;border-left:3.5px solid #0E6B38;background:#F0FDF4;border-radius:5px;font-size:12.5px;display:flex;flex-direction:column;gap:5px">'
        + '<div><strong style="color:#0E6B38">Opening Hook:</strong> ' + esc(p.hook) + '</div>'
        + '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">'
        + (vidLink ? '<a href="' + esc(vidLink.url) + '" target="_blank" rel="noopener" style="padding:3px 9px;border-radius:6px;background:#0E6B38;color:#fff;font-size:11.5px;font-weight:700;text-decoration:none">' + esc(vidLink.label) + '</a>' : '')
        + '<button type="button" id="tig-change-hook-inline" style="padding:3px 9px;border:1px solid #0E6B38;border-radius:6px;background:#fff;color:#0E6B38;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer">Try another Hook</button>'
        + '</div></div>'
      : '';
    var rowsHtml = (p.stages || []).map(function (st, idx) {
      var isIntro = idx === 0 || /^intro/i.test(st.name || '');
      var teacherCell = (isIntro ? introHookHtml : '') + '<div>' + esc(st.teacher) + '</div>';
      return '<tr><th style="text-align:left;background:#F3F6FB;border:1px solid #BDC9D9;padding:7px;vertical-align:top;width:19%">' + esc(st.name) + ' (' + esc(st.minutes) + ' min)</th>'
        + '<td style="border:1px solid #BDC9D9;padding:7px;vertical-align:top">' + teacherCell + '</td>'
        + '<td style="border:1px solid #BDC9D9;padding:7px;vertical-align:top">' + esc(st.learners) + '</td>'
        + '<td style="border:1px solid #BDC9D9;padding:7px;vertical-align:top">' + esc(st.criteria) + '</td></tr>';
    }).join('');

    return '<h2 style="margin:0 0 8px;color:#0B2A5B;font-size:20px">ZamBright Academy — ' + (isOBC ? 'OBC / OBE Lesson Plan (2013)' : 'CBC Lesson Plan (2023 ZECF)') + '</h2>'
      + '<p style="margin:0 0 10px;font-size:13.5px;line-height:1.55">'
      + '<strong>School:</strong> ' + esc(school) + ' &nbsp;|&nbsp; <strong>Teacher:</strong> ' + esc(teacher) + '<br>'
      + '<strong>Subject:</strong> ' + esc(s.subject) + ' &nbsp;|&nbsp; <strong>Class:</strong> ' + esc(cls) + ' &nbsp;|&nbsp; <strong>Date:</strong> ' + esc(date) + ' &nbsp;|&nbsp; <strong>Time:</strong> ' + esc(time) + ' &nbsp;|&nbsp; <strong>Duration:</strong> ' + dur + ' min<br>'
      + '<strong>Enrolled:</strong> Boys ' + esc(eb || '___') + ', Girls ' + esc(eg || '___') + ', Total ' + esc(et) + ' &nbsp;|&nbsp; <strong>Present:</strong> Boys ' + esc(pb || '___') + ', Girls ' + esc(pg || '___') + ', Total ' + esc(pt)
      + '</p>'
      + '<div style="font-size:13.5px;line-height:1.5;margin-bottom:10px">'
      + '<p style="margin:3px 0"><strong>Topic / Sub-topic:</strong> ' + esc(s.topic) + ' / ' + esc(s.subtopic) + '</p>'
      + '<p style="margin:3px 0"><strong>' + (isOBC ? 'Specific Outcome(s) (L.S.B.A.T.)' : 'Specific Competence(s)') + ':</strong> ' + esc(s.code + ' — ' + s.competence) + '</p>'
      + (isOBC ? '' : '<p style="margin:3px 0"><strong>General Competences:</strong> ' + esc((p.generalCompetences || []).join(', ')) + '</p>')
      + (isOBC ? '' : '<p style="margin:3px 0"><strong>Lesson Goal:</strong> ' + esc(p.goal) + '</p>')
      + '<p style="margin:3px 0"><strong>Methodology:</strong> ' + esc(p.methodology) + '</p>'
      + '<p style="margin:3px 0"><strong>Rationale:</strong> ' + ratText + '</p>'
      + '<p style="margin:3px 0"><strong>' + (isOBC ? 'Pre-requisite Knowledge / Skills' : 'Prior Knowledge') + ':</strong> ' + esc(p.priorKnowledge) + '</p>'
      + (isOBC ? '' : '<p style="margin:3px 0"><strong>Learning Environment:</strong> ' + envText + '</p>')
      + '<p style="margin:3px 0"><strong>' + (isOBC ? 'Teaching / Learning Aids' : 'Teaching &amp; Learning Materials') + ':</strong> ' + esc(materials) + '</p>'
      + (isOBC ? '' : '<p style="margin:3px 0"><strong>Expected Standard:</strong> ' + esc(s.standard) + '</p>')
      + '<p style="margin:3px 0"><strong>References:</strong> <a href="' + esc(s.source) + '" target="_blank" rel="noopener">Official CDC Syllabus, PDF p. ' + esc(s.page || '') + '</a>; <a href="https://library.cdcrepository.info/resource.php?id=551&download=1" target="_blank" rel="noopener">CDC Sample Lesson Plan Format</a></p>'
      + '</div>'
      + '<h3 style="margin:12px 0 6px;color:#0B2A5B;font-size:15px">Lesson Development Table</h3>'
      + '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">'
      + '<thead><tr><th style="border:1px solid #BDC9D9;padding:7px;background:#EAF0F9;text-align:left">Stage &amp; Time</th><th style="border:1px solid #BDC9D9;padding:7px;background:#EAF0F9;text-align:left">' + (isOBC ? "Teacher&#39;s Activity" : "Teacher&#39;s Role") + '</th><th style="border:1px solid #BDC9D9;padding:7px;background:#EAF0F9;text-align:left">' + (isOBC ? "Learner&#39;s Activity" : "Learners&#39; Role") + '</th><th style="border:1px solid #BDC9D9;padding:7px;background:#EAF0F9;text-align:left">' + (isOBC ? 'Learning Points / Assessment' : 'Assessment Criteria') + '</th></tr></thead>'
      + '<tbody>' + rowsHtml + '</tbody></table></div>'
      + '<h3 style="margin:12px 0 4px;color:#0B2A5B;font-size:15px">' + (isOBC ? 'Chalkboard Summary / Key Points' : 'Key Notes (Chalkboard Notes)') + '</h3><ul style="margin:4px 0 10px;padding-left:20px;font-size:13.5px">' + notesHtml + '</ul>'
      + tipsHtml
      + '<h3 style="margin:10px 0 4px;color:#0B2A5B;font-size:15px">Class Exercise / Assessment</h3><p style="margin:3px 0;font-size:13.5px">' + esc(p.exercise) + '</p><p style="margin:3px 0;font-size:13px;color:#334155"><strong>Expected Answer (Teacher):</strong> ' + esc(p.exerciseAnswer) + '</p>'
      + '<h3 style="margin:10px 0 4px;color:#0B2A5B;font-size:15px">Homework</h3><p style="margin:3px 0;font-size:13.5px">' + esc(p.homework) + '</p><p style="margin:3px 0;font-size:13px;color:#334155"><strong>Expected Answer (Teacher):</strong> ' + esc(p.homeworkAnswer) + '</p>'
      + '<h3 style="margin:12px 0 4px;color:#0B2A5B;font-size:15px">Lesson Evaluation</h3>'
      + '<p style="margin:4px 0;font-size:13px"><strong>Successes of the lesson:</strong> ___________________________________________________</p>'
      + '<p style="margin:4px 0;font-size:13px"><strong>Challenges of the lesson:</strong> ___________________________________________________</p>'
      + '<p style="margin:4px 0;font-size:13px"><strong>Follow-up Action:</strong> ___________________________________________________</p>';
  }

  function renderSchemeHTML(d) {
    var rows = (d.rows || []).map(function (r) {
      var acts = (r.activities || []).map(function (a) { return a.text; }).join('; ');
      return '<tr>'
        + '<td style="border:1px solid #BDC9D9;padding:6px">Wk ' + esc(r.week) + ' (' + esc(r.periods) + 'p)</td>'
        + '<td style="border:1px solid #BDC9D9;padding:6px"><strong>' + esc(r.topic) + '</strong><br>' + esc(r.subtopic) + '</td>'
        + '<td style="border:1px solid #BDC9D9;padding:6px"><strong>' + esc(r.code) + '</strong> ' + esc(r.competence) + '</td>'
        + '<td style="border:1px solid #BDC9D9;padding:6px">' + esc(r.standard) + '</td>'
        + '<td style="border:1px solid #BDC9D9;padding:6px">' + esc(acts) + '</td>'
        + '<td style="border:1px solid #BDC9D9;padding:6px">' + esc(r.suggestions.resources) + '</td>'
        + '<td style="border:1px solid #BDC9D9;padding:6px">' + esc(r.suggestions.assessment) + '</td>'
        + '</tr>';
    }).join('');
    return '<h2 style="margin:0 0 8px;color:#0B2A5B;font-size:20px">ZamBright Academy — Scheme of Work</h2>'
      + '<p style="margin:0 0 10px;font-size:13.5px"><strong>Subject:</strong> ' + esc(d.source.subject) + ' &nbsp;|&nbsp; <strong>Form:</strong> ' + esc(d.source.form) + ' &nbsp;|&nbsp; <strong>Term:</strong> ' + esc(d.source.term) + '</p>'
      + '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px">'
      + '<thead><tr><th style="border:1px solid #BDC9D9;padding:6px;background:#EAF0F9">Week</th><th style="border:1px solid #BDC9D9;padding:6px;background:#EAF0F9">Topic / Sub-topic</th><th style="border:1px solid #BDC9D9;padding:6px;background:#EAF0F9">Specific Competence</th><th style="border:1px solid #BDC9D9;padding:6px;background:#EAF0F9">Expected Standard</th><th style="border:1px solid #BDC9D9;padding:6px;background:#EAF0F9">Learning Activities</th><th style="border:1px solid #BDC9D9;padding:6px;background:#EAF0F9">Resources</th><th style="border:1px solid #BDC9D9;padding:6px;background:#EAF0F9">Assessment</th></tr></thead>'
      + '<tbody>' + rows + '</tbody></table></div>';
  }

  async function generateNow() {
    if (busy) return;
    var status = $('tig-gen-status');
    var outWrap = $('tig-result-wrap');
    var out = $('tig-output');
    var subj = ($('plan-subject') && $('plan-subject').value) || 'Physics';
    var doc = getDoc(subj);
    var schemeMode = isSchemeMode();

    if (!doc || !currentRows.length) {
      status.textContent = 'Please select a subject and form with syllabus entries loaded first.';
      status.style.color = '#991B1B';
      return;
    }

    busy = true;
    $('btn-plan-go').disabled = true;
    outWrap.hidden = true;
    status.style.color = '#0B2A5B';
    status.textContent = schemeMode ? 'Generating your Scheme of Work…' : 'Generating your official 5-stage Lesson Plan…';

    try {
      var payload;
      if (schemeMode) {
        var ids = Array.prototype.slice.call(document.querySelectorAll('.tig-sch-cb:checked')).map(function (c) { return c.value; });
        if (!ids.length || ids.length > 16) throw Error('Select between 1 and 16 competencies for your Scheme of Work.');
        payload = {
          task: 'scheme',
          docId: doc.id,
          form: getFormNumber(),
          ids: ids,
          week: Number($('tig-week').value) || 1,
          periods: Number($('tig-periods').value) || 4,
          term: $('tig-term').value || 'Term 1',
          teacherPreferences: chatHistory.slice(-10)
        };
      } else {
        var rowId = $('tig-competence').value;
        var actIdx = Number($('tig-activity').value) || 0;
        var dur = Number($('tig-duration').value) || 80;
        var eb = Number($('tig-boys-enr').value) || 0;
        var eg = Number($('tig-girls-enr').value) || 0;
        if (!rowId) throw Error('Select a specific competence first.');
        payload = {
          curriculum: getCurriculum(),
          docId: doc.id,
          id: rowId,
          form: getFormNumber(),
          activityIndex: actIdx,
          duration: dur,
          classSize: (eb + eg) > 0 ? (eb + eg) : 45,
          term: $('tig-term').value || 'Term 1',
          selectedHook: (getCurriculum() === 'cbc' && $('tig-hook-input')) ? ($('tig-hook-input').value || '').trim() : '',
          teacherPreferences: chatHistory.slice(-10)
        };
      }

      var res = await fetch('/api/teacher-lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      var d = await res.json();
      if (!res.ok) throw Error(d.error || ('Generation failed (HTTP ' + res.status + ')'));

      var hadPreChat = chatHistory.length > 0;
      lastKind = schemeMode ? 'scheme' : 'lesson';
      lastData = d;
      if (hadPreChat) {
        var docLabel = schemeMode ? 'Scheme of Work' : 'lesson plan';
        chatHistory.push({ role: 'assistant', text: 'I generated your ' + docLabel + ' above using all the ideas and preferences we discussed in this chat.' });
        refreshChatChips();
        appendChatBubble('assistant', 'Your ' + docLabel + ' is ready above — I integrated our discussion into it. Tell me if you want to adjust anything else.', true);
        if ($('tig-chat-status')) {
          $('tig-chat-status').style.color = '#0E6B38';
          $('tig-chat-status').textContent = 'Integrated into ' + docLabel + ' above!';
        }
      } else {
        chatHistory = [];
        chatCount = 0;
        resetChatUI();
      }
      lastHtml = schemeMode ? renderSchemeHTML(d) : renderLessonHTML(d);
      out.innerHTML = lastHtml;
      if (!schemeMode && d.curriculum === 'cbc' && d.plan && d.plan.hook && seenHooks.indexOf(d.plan.hook) === -1) {
        seenHooks.push(d.plan.hook);
      }
      var inlineHookBtn = $('tig-change-hook-inline');
      if (inlineHookBtn) {
        inlineHookBtn.addEventListener('click', function () {
          var wrap = $('tig-hook-wrap');
          if (wrap) { wrap.hidden = false; wrap.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
          fetchHooks();
        });
      }
      outWrap.hidden = false;
      status.style.color = '#0E6B38';
      status.textContent = (schemeMode ? 'Scheme of Work ready!' : (getCurriculum() === 'obc' ? 'OBC Lesson Plan ready!' : 'CBC Hook-based Lesson Plan ready!')) + ' Review before teaching.';
      outWrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      status.style.color = '#991B1B';
      status.textContent = e.message || 'Could not generate right now. Please try again.';
    } finally {
      busy = false;
      $('btn-plan-go').disabled = false;
    }
  }

  async function fetchHooks() {
    if (hookBusy) return;
    var btn = $('tig-suggest-hooks');
    var hStatus = $('tig-hooks-status');
    var hList = $('tig-hooks-list');
    var hInput = $('tig-hook-input');
    var subj = ($('plan-subject') && $('plan-subject').value) || 'Physics';
    var doc = getDoc(subj);
    var rowId = $('tig-competence') && $('tig-competence').value;
    var actIdx = Number(($('tig-activity') && $('tig-activity').value) || 0);
    if (!doc || !rowId) {
      hStatus.hidden = false;
      hStatus.style.color = '#991B1B';
      hStatus.textContent = 'Select a subject, form, and specific competence first.';
      return;
    }
    hookBusy = true;
    btn.disabled = true;
    hStatus.hidden = false;
    hStatus.style.color = '#0E6B38';
    hStatus.textContent = seenHooks.length ? 'Generating 3 fresh CBC hooks…' : 'Generating 3 CBC hook options…';
    try {
      var res = await fetch('/api/teacher-lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'hooks',
          docId: doc.id,
          id: rowId,
          form: getFormNumber(),
          activityIndex: actIdx,
          previousHooks: seenHooks.slice(-9)
        })
      });
      var d = await res.json();
      if (!res.ok) throw Error(d.error || 'Could not load hooks.');
      hList.innerHTML = '';
      (d.hooks || []).forEach(function (h) {
        if (h.text && seenHooks.indexOf(h.text) === -1) seenHooks.push(h.text);
        var card = document.createElement('button');
        card.type = 'button';
        card.style.cssText = 'text-align:left;padding:9px 10px;border:1.2px solid #86EFAC;border-radius:10px;background:#fff;cursor:pointer;font:inherit;font-size:12.5px;color:#0F172A;line-height:1.4';
        var vLink = extractHookVideoLink(h.text);
        card.innerHTML = '<div style="font-weight:700;color:#0E6B38;font-size:11.5px;margin-bottom:2px">' + esc(h.style) + ' — ' + esc(h.title) + '</div>'
          + '<div>' + esc(h.text) + '</div>'
          + (vLink ? '<div style="margin-top:4px"><a href="' + esc(vLink.url) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="color:#0E6B38;font-weight:700;font-size:11.5px;text-decoration:underline">' + esc(vLink.label) + '</a></div>' : '');
        card.addEventListener('click', function () {
          hInput.value = h.text;
          Array.prototype.forEach.call(hList.children, function (el) { el.style.borderColor = '#86EFAC'; el.style.background = '#fff'; });
          card.style.borderColor = '#0E6B38';
          card.style.background = '#DCFCE7';
          hStatus.style.color = '#0E6B38';
          hStatus.textContent = 'Hook selected! Click "Generate Lesson Plan" to build the lesson around it.';
        });
        hList.appendChild(card);
      });
      hList.hidden = false;
      hStatus.textContent = 'Tap any hook to use it, or click "Try 3 more hooks" for fresh options.';
      btn.textContent = 'Try 3 more hooks';
    } catch (e) {
      hStatus.style.color = '#991B1B';
      hStatus.textContent = e.message || 'Could not generate hooks right now.';
    } finally {
      hookBusy = false;
      btn.disabled = false;
    }
  }

  async function checkHook() {
    if (hookBusy) return;
    var btn = $('tig-check-hook');
    var hStatus = $('tig-hooks-status');
    var hInput = $('tig-hook-input');
    var fb = $('tig-hook-feedback');
    var draft = (hInput && hInput.value || '').trim();
    var subj = ($('plan-subject') && $('plan-subject').value) || 'Physics';
    var doc = getDoc(subj);
    var rowId = $('tig-competence') && $('tig-competence').value;
    var actIdx = Number(($('tig-activity') && $('tig-activity').value) || 0);
    if (!doc || !rowId) {
      hStatus.hidden = false;
      hStatus.style.color = '#991B1B';
      hStatus.textContent = 'Select a subject, form, and specific competence first.';
      return;
    }
    if (draft.length < 6) {
      hStatus.hidden = false;
      hStatus.style.color = '#92400e';
      hStatus.textContent = 'Type your hook idea in the box above first, then click Check / Refine.';
      if (hInput) hInput.focus();
      return;
    }
    hookBusy = true;
    btn.disabled = true;
    if (fb) fb.hidden = true;
    hStatus.hidden = false;
    hStatus.style.color = '#0B2A5B';
    hStatus.textContent = 'Reviewing your hook…';
    try {
      var res = await fetch('/api/teacher-lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'hook-check',
          docId: doc.id,
          id: rowId,
          form: getFormNumber(),
          activityIndex: actIdx,
          hook: draft
        })
      });
      var d = await res.json();
      if (!res.ok) throw Error(d.error || 'Could not review hook.');
      hStatus.hidden = true;
      var vLink = extractHookVideoLink(d.improvedHook);
      fb.innerHTML = '<div style="font-weight:700;color:#0B2A5B;margin-bottom:3px">' + esc(d.verdict) + '</div>'
        + '<div style="margin-bottom:7px">' + esc(d.feedback) + '</div>'
        + '<div style="padding:7px 9px;background:#fff;border:1px solid #93C5FD;border-radius:8px">'
        + '<div style="font-size:11.5px;font-weight:700;color:#0E6B38;margin-bottom:2px">Suggested Refined Hook</div>'
        + '<div>' + esc(d.improvedHook) + '</div>'
        + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">'
        + '<button type="button" id="tig-use-refined-hook" style="padding:4px 10px;border:none;border-radius:6px;background:#0E6B38;color:#fff;font:inherit;font-size:12px;font-weight:700;cursor:pointer">Use this hook</button>'
        + (vLink ? '<a href="' + esc(vLink.url) + '" target="_blank" rel="noopener" style="padding:4px 10px;border:1px solid #0E6B38;border-radius:6px;color:#0E6B38;font-size:12px;font-weight:700;text-decoration:none">' + esc(vLink.label) + '</a>' : '')
        + '</div></div>';
      fb.hidden = false;
      var useBtn = $('tig-use-refined-hook');
      if (useBtn) {
        useBtn.addEventListener('click', function () {
          hInput.value = d.improvedHook;
          hStatus.hidden = false;
          hStatus.style.color = '#0E6B38';
          hStatus.textContent = 'Refined hook applied! Click "Generate Lesson Plan" to build the lesson around it.';
        });
      }
    } catch (e) {
      hStatus.style.color = '#991B1B';
      hStatus.textContent = e.message || 'Could not review the hook right now.';
    } finally {
      hookBusy = false;
      btn.disabled = false;
    }
  }

  function getSelectedSourceContext() {
    var subj = ($('plan-subject') && $('plan-subject').value) || '';
    var doc = getDoc(subj);
    var rowId = $('tig-competence') && $('tig-competence').value;
    var row = currentRows.find(function (r) { return r.id === rowId; }) || null;
    var actIdx = Number(($('tig-activity') && $('tig-activity').value) || 0);
    return {
      subject: (doc && doc.subject) || subj || 'General',
      form: getFormNumber(),
      topic: row ? row.topic : (($('tig-topic') && $('tig-topic').value) || ''),
      subtopic: row ? row.subtopic : (($('tig-subtopic') && $('tig-subtopic').value) || ''),
      code: row ? row.code : '',
      competence: row ? row.competence : '',
      standard: row ? row.standard : '',
      activity: (row && row.activities && row.activities[actIdx]) ? row.activities[actIdx].text : '',
      draftHook: ($('tig-hook-input') && $('tig-hook-input').value || '').trim()
    };
  }

  function autoSizeChatInput() {
    var inp = $('tig-chat-input');
    if (!inp) return;
    inp.style.height = 'auto';
    inp.style.height = Math.min(120, Math.max(24, inp.scrollHeight)) + 'px';
  }

  function setChatPanelOpen(open) {
    var panel = $('tig-chat-panel');
    if (!panel) return;
    panel.hidden = !open;
    panel.style.display = open ? 'flex' : 'none';
  }

  function refreshChatChips() {
    var chips = $('tig-chat-chips'), jump = $('tig-chat-jump');
    if (jump) jump.hidden = !lastData;
    if (!chips) return;
    var items = !lastData
      ? ['Suggest a practical activity with local materials', 'Give me a real-life Zambian hook idea', 'What common misconception should I watch for?']
      : (lastKind === 'scheme'
          ? ['Use more locally available resources', 'Make assessments more practical', 'Suggest outdoor activities where possible']
          : (lastData.curriculum === 'obc'
              ? ['Shorten the chalkboard summary', 'Add one more worked example in Stage 2', 'Make the exercise slightly harder']
              : ['Make Stage 2 more learner-centered', 'Adapt for a class with no lab equipment', 'Shorten the chalkboard notes', 'Change the hook to an outdoor activity']));
    chips.innerHTML = '';
    items.forEach(function (txt) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = txt;
      b.style.cssText = 'padding:5px 10px;border:1px solid #CBD5E1;border-radius:999px;background:#F8FAFC;color:#0B2A5B;font:inherit;font-size:11.5px;font-weight:600;cursor:pointer';
      b.addEventListener('click', function () {
        var inp = $('tig-chat-input');
        if (inp) { inp.value = txt; autoSizeChatInput(); inp.focus(); }
      });
      chips.appendChild(b);
    });
  }

  function resetChatUI() {
    var log = $('tig-chat-log'), status = $('tig-chat-status'), count = $('tig-chat-count');
    if (log) log.innerHTML = '';
    if (status) status.textContent = '';
    if (count) count.textContent = chatCount + ' / ' + MAX_CHAT + ' edits used';
    refreshChatChips();
  }

  function appendChatBubble(role, text, updated) {
    var log = $('tig-chat-log');
    if (!log) return;
    var wrap = document.createElement('div');
    var isUser = role === 'user';
    wrap.style.cssText = 'padding:8px 12px;border-radius:14px;font-size:13px;line-height:1.45;max-width:90%;white-space:pre-wrap;'
      + (isUser ? 'align-self:flex-end;background:#0B2A5B;color:#fff' : 'align-self:flex-start;background:#F1F5F9;color:#0F172A;border:1px solid #E2E8F0');
    wrap.innerHTML = (updated ? '<div style="font-size:11px;font-weight:700;color:#0E6B38;margin-bottom:2px">Document updated above ✓</div>' : '') + esc(text);
    log.appendChild(wrap);
    log.scrollTop = log.scrollHeight;
  }

  async function sendChat() {
    if (chatBusy) return;
    var inp = $('tig-chat-input'), status = $('tig-chat-status'), btn = $('tig-chat-send'), count = $('tig-chat-count');
    var msg = (inp && inp.value || '').trim();
    if (!msg) return;
    setChatPanelOpen(true);
    // If the teacher approves and asks to build/generate the lesson plan or scheme of work directly from the chat box
    var wantsLesson = !lastData && !isSchemeMode() && /\b(make|generate|create|build|write|produce|put\s+it\s+in)\b.{0,30}\b(lesson\s*plan|plan)\b/i.test(msg);
    var wantsScheme = !lastData && isSchemeMode() && /\b(make|generate|create|build|write|produce|put\s+it\s+in)\b.{0,30}\b(scheme|scheme\s+of\s+work)\b/i.test(msg);
    if (wantsLesson || wantsScheme) {
      inp.value = '';
      autoSizeChatInput();
      appendChatBubble('user', msg, false);
      chatHistory.push({ role: 'user', text: msg });
      status.style.color = '#0B2A5B';
      status.textContent = wantsScheme ? 'Building your Scheme of Work with our ideas…' : 'Building your lesson plan with our ideas…';
      await generateNow();
      return;
    }
    if (chatCount >= MAX_CHAT) {
      status.style.color = '#92400e';
      status.textContent = 'You reached the ' + MAX_CHAT + '-message limit for this chat. Click "New chat" to start fresh.';
      return;
    }
    chatBusy = true;
    btn.disabled = true;
    inp.value = '';
    autoSizeChatInput();
    appendChatBubble('user', msg, false);
    status.style.color = '#0B2A5B';
    status.textContent = 'Thinking…';
    try {
      var payload = !lastData
        ? { task: 'chat', kind: 'assistant', curriculum: getCurriculum(), message: msg, history: chatHistory.slice(-10), source: getSelectedSourceContext() }
        : (lastKind === 'scheme'
            ? { task: 'chat', kind: 'scheme', curriculum: getCurriculum(), message: msg, history: chatHistory.slice(-10), source: lastData.source, rows: lastData.rows }
            : { task: 'chat', kind: 'lesson', curriculum: lastData.curriculum || getCurriculum(), duration: Number($('tig-duration').value) || 80, message: msg, history: chatHistory.slice(-10), source: lastData.source, plan: lastData.plan });
      var res = await fetch('/api/teacher-lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      var d = await res.json();
      if (!res.ok) throw Error(d.error || 'Could not update right now.');
      chatCount++;
      if (count) count.textContent = chatCount + ' / ' + MAX_CHAT + ' edits used';
      chatHistory.push({ role: 'user', text: msg });
      chatHistory.push({ role: 'assistant', text: d.reply });
      if (d.updated && lastData) {
        if (lastKind === 'scheme' && Array.isArray(d.rows)) {
          var byId = {};
          d.rows.forEach(function (r) { byId[r.id] = r; });
          lastData.rows = lastData.rows.map(function (r) {
            return byId[r.id] ? Object.assign({}, r, { suggestions: { resources: byId[r.id].resources, assessment: byId[r.id].assessment, environment: byId[r.id].environment, teacherNotes: byId[r.id].teacherNotes } }) : r;
          });
          lastHtml = renderSchemeHTML(lastData);
          $('tig-output').innerHTML = lastHtml;
        } else if (lastKind === 'lesson' && d.plan) {
          lastData.plan = d.plan;
          lastHtml = renderLessonHTML(lastData);
          $('tig-output').innerHTML = lastHtml;
          var inlineHookBtn = $('tig-change-hook-inline');
          if (inlineHookBtn) {
            inlineHookBtn.addEventListener('click', function () {
              var wrap = $('tig-hook-wrap');
              if (wrap) { wrap.hidden = false; wrap.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
              fetchHooks();
            });
          }
        }
      }
      appendChatBubble('assistant', d.reply, Boolean(d.updated));
      status.style.color = '#0E6B38';
      status.textContent = d.updated ? 'Updated! Check the document above.' : '';
    } catch (e) {
      status.style.color = '#991B1B';
      status.textContent = e.message || 'Could not complete chat request.';
    } finally {
      chatBusy = false;
      btn.disabled = false;
    }
  }

  function wire() {
    var box = $('tig-box');
    if (!box) return;

    // Pre-fill teacher/school from Teaching File if available
    try {
      var tf = JSON.parse(localStorage.getItem('zambright_teaching_file_v1') || 'null');
      if (tf) {
        if (tf.name && $('tig-teacher')) $('tig-teacher').value = tf.name;
        if (tf.school && $('tig-school')) $('tig-school').value = tf.school;
      }
    } catch (e) {}

    function resetHooks() {
      seenHooks = [];
      if ($('tig-hook-input')) $('tig-hook-input').value = '';
      if ($('tig-hook-feedback')) { $('tig-hook-feedback').innerHTML = ''; $('tig-hook-feedback').hidden = true; }
      if ($('tig-hooks-list')) { $('tig-hooks-list').innerHTML = ''; $('tig-hooks-list').hidden = true; }
      if ($('tig-hooks-status')) $('tig-hooks-status').hidden = true;
      if ($('tig-suggest-hooks')) $('tig-suggest-hooks').textContent = 'Suggest 3 AI Hooks';
    }

    $('tig-topic').addEventListener('change', function () { resetHooks(); fillSubtopics(); });
    $('tig-subtopic').addEventListener('change', function () { resetHooks(); fillCompetences(); });
    $('tig-competence').addEventListener('change', function () { resetHooks(); fillActivities(); });
    $('tig-activity').addEventListener('change', resetHooks);
    if ($('tig-suggest-hooks')) $('tig-suggest-hooks').addEventListener('click', fetchHooks);
    if ($('tig-check-hook')) $('tig-check-hook').addEventListener('click', checkHook);
    if ($('tig-chat-send')) $('tig-chat-send').addEventListener('click', sendChat);
    if ($('tig-chat-plus')) $('tig-chat-plus').addEventListener('click', function () {
      var panel = $('tig-chat-panel');
      if (!panel) return;
      if (panel.hidden) { refreshChatChips(); }
      setChatPanelOpen(panel.hidden);
    });
    if ($('tig-chat-close')) $('tig-chat-close').addEventListener('click', function () { setChatPanelOpen(false); });
    if ($('tig-chat-clear')) $('tig-chat-clear').addEventListener('click', function () {
      chatHistory = [];
      chatCount = 0;
      resetChatUI();
    });
    if ($('tig-chat-jump')) $('tig-chat-jump').addEventListener('click', function () {
      var outWrap = $('tig-result-wrap');
      if (outWrap && !outWrap.hidden) outWrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    if ($('tig-chat-input')) {
      $('tig-chat-input').addEventListener('input', autoSizeChatInput);
      $('tig-chat-input').addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); sendChat(); }
      });
    }
    resetChatUI();
    $('plan-grade').addEventListener('change', populateSelectors);
    $('plan-subject').addEventListener('change', populateSelectors);
    $('plan-curr-cbc').addEventListener('click', function () { setTimeout(populateSelectors, 30); });
    $('plan-curr-obc').addEventListener('click', function () { setTimeout(populateSelectors, 30); });

    // Override Continue button in app.html (capture phase so we stay INSIDE app.html — no Teacher Studio redirect!)
    var goBtn = $('btn-plan-go');
    goBtn.addEventListener('click', function (ev) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      generateNow();
    }, true);

    $('tig-print').addEventListener('click', function () {
      var w = window.open('', '_blank');
      if (!w) { window.print(); return; }
      w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>ZamBright Academy — ' + (lastKind === 'scheme' ? 'Scheme of Work' : 'Lesson Plan') + '</title><style>body{font-family:Arial,sans-serif;font-size:11pt;color:#111;margin:14mm}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:6px;vertical-align:top;font-size:9.5pt}h2,h3{color:#0B2A5B}</style></head><body>' + $('tig-output').innerHTML + '</body></html>');
      w.document.close();
      w.focus();
      setTimeout(function () { w.print(); }, 250);
    });

    $('tig-word').addEventListener('click', function () {
      var html = '<!doctype html><html><head><meta charset="utf-8"><title>ZamBright Academy</title><style>body{font-family:Arial;font-size:11pt}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:6px;vertical-align:top}</style></head><body>' + $('tig-output').innerHTML + '</body></html>';
      var u = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/msword' }));
      var a = document.createElement('a');
      a.href = u;
      a.download = 'ZamBright-' + lastKind + '.doc';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
    });

    $('tig-copy').addEventListener('click', async function () {
      try {
        await navigator.clipboard.writeText($('tig-output').innerText);
        $('tig-gen-status').textContent = 'Copied to clipboard.';
      } catch (e) {
        $('tig-gen-status').textContent = 'Select and copy the document text manually.';
      }
    });

    // Whenever screen-teacher-plan becomes visible, refresh syllabus entries cleanly
    var target = $('screen-teacher-plan');
    if (target && window.MutationObserver) {
      var obs = new MutationObserver(function () {
        if (!target.hidden) populateSelectors();
      });
      obs.observe(target, { attributes: true, attributeFilter: ['hidden'] });
    }
    if (target && !target.hidden) populateSelectors();
  }

  window.addEventListener('DOMContentLoaded', function () { setTimeout(wire, 80); });
})();
