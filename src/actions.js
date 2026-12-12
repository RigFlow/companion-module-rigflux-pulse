import {
	segment,
	planeClearPath,
	stageLayoutPath,
	tempoPath,
	BPM_RANGE,
	crosspointPath,
	retargetPath,
	MAX_CHANNELS,
} from './pulse.js'

/**
 * A text field for a named item in the show (timer, prop, look, text layer).
 * @returns {import('@companion-module/base').CompanionInputFieldTextInput}
 */
function nameField(label, tooltip) {
	return { type: 'textinput', id: 'name', label, default: '', tooltip, useVariables: true }
}

/** @returns {import('@companion-module/base').CompanionInputFieldDropdown} */
function cueField(cueChoices) {
	return {
		type: 'dropdown',
		id: 'cue',
		label: 'Cue',
		choices: cueChoices,
		default: cueChoices[0]?.id ?? '',
		allowCustom: true,
		tooltip: 'Pick a cue, or type its number',
	}
}

/** An option's value as text. Companion resolves variables before the callback runs. */
function text(value) {
	return String(value ?? '').trim()
}

/**
 * @param {import('./main.js').default} self
 * @param {{ lists?: { name: string }[], targetSets?: { name: string }[] }} items
 * @param {string[]} stageLayouts
 */
export function UpdateActions(self, cueChoices, items = { lists: [] }, stageLayouts = []) {
	const lists = (items.lists ?? []).map((l) => ({ id: l.name, label: l.name }))
	const sets = (items.targetSets ?? []).map((s) => ({ id: s.name, label: s.name }))
	const layouts = stageLayouts.map((name) => ({ id: name, label: name }))
	self.setActionDefinitions({
		go: {
			name: 'GO (next cue)',
			description: 'Fires the cue after the live one, as the GO button in Pulse does.',
			options: [],
			callback: () => self.send('POST', '/transport/next'),
		},
		back: {
			name: 'Back (previous cue)',
			options: [],
			callback: () => self.send('POST', '/transport/previous'),
		},
		refire: {
			name: 'Fire the live cue again',
			options: [],
			callback: () => self.send('POST', '/transport/go'),
		},
		fire_cue: {
			name: 'Fire a cue',
			options: [cueField(cueChoices)],
			callback: async (action) => {
				const cue = text(action.options.cue)
				if (cue) await self.send('POST', `/cues/${segment(cue)}/go`)
			},
		},
		crosspoint: {
			name: 'Audio routing: set a crosspoint',
			description:
				'Moves one crosspoint of the audio matrix on every layer with a matrix that a cue has playing — a source channel on an output, cut or faded. The layer needs its matrix turned on in Pulse.',
			options: [
				cueField(cueChoices),
				{ type: 'number', id: 'input', label: 'Source channel', default: 1, min: 1, max: MAX_CHANNELS },
				{ type: 'number', id: 'output', label: 'Output', default: 1, min: 1, max: MAX_CHANNELS },
				{
					type: 'textinput',
					id: 'level',
					label: 'Level (dB, or off)',
					default: '0',
					useVariables: true,
					tooltip: 'From -60 to +12 dB, or off for silence',
				},
				{
					type: 'number',
					id: 'seconds',
					label: 'Fade time (seconds, 0 to cut)',
					default: 0,
					min: 0,
					max: 600,
					step: 0.1,
				},
			],
			callback: async (action) => {
				const { cue, input, output, level, seconds } = action.options
				const path = crosspointPath(text(cue), input, output, text(level), seconds)
				if (!path) {
					self.log('warn', `“${text(level)}” on ${input} → ${output} isn’t a crosspoint move Pulse takes`)
					return
				}
				await self.send('POST', path)
			},
		},
		retarget: {
			name: 'Target: point a cue at another cue',
			description:
				'Points a Start, Stop, Goto or other control cue at a different cue until a reset — what a Target cue does in Pulse. Reset that cue to put it back.',
			options: [
				{
					...cueField(cueChoices),
					label: 'Control cue',
					tooltip: 'The Start, Stop, Goto… to change. Pick it, or type its number',
				},
				{
					type: 'dropdown',
					id: 'to',
					label: 'Now acts on',
					choices: [{ id: 'everything', label: 'Everything' }, ...cueChoices],
					default: cueChoices[0]?.id ?? 'everything',
					allowCustom: true,
					tooltip: 'A cue, or Everything for a Stop, Pause, Resume, Reset or Devamp',
				},
			],
			callback: async (action) => {
				const path = retargetPath(text(action.options.cue), text(action.options.to))
				if (!path) {
					self.log('warn', 'Pick the control cue to change and the cue it should act on')
					return
				}
				await self.send('POST', path)
			},
		},
		stage_message: {
			name: 'Stage message: show',
			description: 'Shows a message to the stage display. Leave it empty to clear.',
			options: [{ type: 'textinput', id: 'text', label: 'Message', default: '', useVariables: true }],
			callback: async (action) => {
				await self.send('POST', '/stage-message', { text: text(action.options.text) })
			},
		},
		stage_message_clear: {
			name: 'Stage message: clear',
			options: [],
			callback: () => self.send('POST', '/stage-message', { text: '' }),
		},
		text_set: {
			name: 'Text layer: set',
			options: [
				nameField('Text layer', 'The text layer’s name in the show'),
				{ type: 'textinput', id: 'text', label: 'Text', default: '', useVariables: true },
			],
			callback: async (action) => {
				const name = text(action.options.name)
				if (!name) return
				await self.send('POST', `/text/${segment(name)}`, { text: text(action.options.text) })
			},
		},
		text_revert: {
			name: 'Text layer: back to the show’s text',
			options: [nameField('Text layer', 'The text layer’s name in the show')],
			callback: async (action) => {
				const name = text(action.options.name)
				if (name) await self.send('DELETE', `/text/${segment(name)}`)
			},
		},
		timer: {
			name: 'Timer',
			options: [
				nameField('Timer', 'The timer’s name in the show'),
				{
					type: 'dropdown',
					id: 'command',
					label: 'Command',
					default: 'start',
					choices: [
						{ id: 'start', label: 'Start' },
						{ id: 'stop', label: 'Stop' },
						{ id: 'reset', label: 'Reset' },
						{ id: 'restart', label: 'Restart' },
					],
				},
			],
			callback: async (action) => {
				const name = text(action.options.name)
				if (name) await self.send('POST', `/timers/${segment(name)}/${action.options.command}`)
			},
		},
		prop: {
			name: 'Prop',
			options: [
				nameField('Prop', 'The prop’s name in the show'),
				{
					type: 'dropdown',
					id: 'command',
					label: 'Command',
					default: 'toggle',
					choices: [
						{ id: 'show', label: 'Show' },
						{ id: 'hide', label: 'Hide' },
						{ id: 'toggle', label: 'Toggle' },
					],
				},
			],
			callback: async (action) => {
				const name = text(action.options.name)
				if (name) await self.send('POST', `/props/${segment(name)}/${action.options.command}`)
			},
		},
		look: {
			name: 'Look: recall',
			options: [nameField('Look', 'The look’s name in the show')],
			callback: async (action) => {
				const name = text(action.options.name)
				if (name) await self.send('POST', `/looks/${segment(name)}`)
			},
		},
		look_clear: {
			name: 'Look: clear',
			options: [],
			callback: () => self.send('DELETE', '/looks'),
		},
		announcement: {
			name: 'Announcement: play',
			description:
				'Runs a second cue on the screens it targets, alongside the live cue: announcements in the foyer while the show carries on.',
			options: [cueField(cueChoices)],
			callback: async (action) => {
				const cue = text(action.options.cue)
				if (cue) await self.send('POST', `/announcement/${segment(cue)}`)
			},
		},
		clear: {
			name: 'Clear',
			description: 'Clears until the next cue, as the clear buttons in Pulse do. All is the panic button.',
			options: [
				{
					type: 'dropdown',
					id: 'what',
					label: 'Clear',
					default: 'all',
					choices: [
						{ id: 'all', label: 'Everything' },
						{ id: 'slide', label: 'Slide (text)' },
						{ id: 'media', label: 'Media (video, images, live inputs)' },
						{ id: 'audio', label: 'Audio' },
						{ id: 'props', label: 'Props' },
						{ id: 'announcement', label: 'Announcement' },
					],
				},
			],
			callback: async (action) => {
				const what = text(action.options.what) || 'all'
				await self.send('POST', what === 'all' ? '/clear' : `/clear/${segment(what)}`)
			},
		},
		clear_plane: {
			name: 'Clear a target set’s background or foreground',
			description:
				'Clears one plane of one target set until a cue puts something on it again: the side wall’s slide, without touching the main screen. Props stay.',
			options: [
				{
					type: 'dropdown',
					id: 'set',
					label: 'Target set',
					choices: sets,
					default: sets[0]?.id ?? '',
					allowCustom: true,
					tooltip: 'Pick a target set, or type its name',
				},
				{
					type: 'dropdown',
					id: 'plane',
					label: 'Plane',
					default: 'foreground',
					choices: [
						{ id: 'foreground', label: 'Foreground (slides)' },
						{ id: 'background', label: 'Background (media)' },
					],
				},
			],
			callback: async (action) => {
				const set = text(action.options.set)
				if (set) await self.send('POST', planeClearPath(set, action.options.plane))
			},
		},
		stage_layout: {
			name: 'Stage layout: switch',
			description:
				'Switches a stage screen to another stage layout live, as ProPresenter’s Screens menu does: the band’s layout for the songs, the speaker’s for the sermon.',
			options: [
				{
					type: 'textinput',
					id: 'screen',
					label: 'Stage screen',
					default: '',
					tooltip: 'The stage screen’s name in Pulse. Leave it empty for every stage screen.',
					useVariables: true,
				},
				{
					type: 'dropdown',
					id: 'layout',
					label: 'Stage layout',
					choices: layouts,
					default: layouts[0]?.id ?? '',
					allowCustom: true,
					tooltip: 'Pick a stage layout, or type its name',
				},
			],
			callback: async (action) => {
				const layout = text(action.options.layout)
				if (layout) await self.send('POST', stageLayoutPath(text(action.options.screen), layout))
			},
		},
		...Object.fromEntries(
			['stop', 'pause', 'resume'].map((verb) => [
				verb,
				{
					name: { stop: 'Stop', pause: 'Pause', resume: 'Resume' }[verb],
					description: {
						stop: 'Takes a cue’s layers off screen, or everything. Props stay.',
						pause: 'Freezes a cue’s timelines, video and sound, or everything on screen.',
						resume: 'Carries on from where a pause froze it.',
					}[verb],
					options: [
						{
							type: 'dropdown',
							id: 'cue',
							label: 'Cue',
							choices: [{ id: '', label: 'Everything' }, ...cueChoices],
							default: '',
							allowCustom: true,
							tooltip: 'Everything, or pick or type a cue number',
						},
					],
					callback: async (action) => {
						const cue = text(action.options.cue)
						await self.send('POST', cue ? `/cues/${segment(cue)}/${verb}` : `/${verb}`)
					},
				},
			]),
		),
		pause_toggle: {
			name: 'Pause / resume',
			description: 'Pauses everything on screen, or resumes if something is paused — one button for both.',
			options: [],
			callback: () => self.send('POST', self.state?.isPaused ? '/resume' : '/pause'),
		},
		go_list: {
			name: 'GO a list that runs on its own',
			description:
				'Fires the next cue of an independent list (a foyer loop, stings) without moving the show’s playhead.',
			options: [
				{
					type: 'dropdown',
					id: 'list',
					label: 'List',
					choices: lists,
					default: lists[0]?.id ?? '',
					allowCustom: true,
					tooltip: 'Pick a list, or type its name',
				},
			],
			callback: async (action) => {
				const list = text(action.options.list)
				if (list) await self.send('POST', `/playlists/${segment(list)}/go`)
			},
		},
		take_over: {
			name: 'Take over as leader',
			description:
				'On a backup engine: become the leader. For a pair, whose backup never takes over by itself. Only when the leader has stopped.',
			options: [],
			callback: () => self.send('POST', '/take-over'),
		},
		announcement_clear: {
			name: 'Announcement: end',
			options: [],
			callback: () => self.send('DELETE', '/announcement'),
		},
		tempo_tap: {
			name: 'Tempo: tap',
			description:
				'Tap on each beat to set the beat clock’s tempo. One tap puts the beat there; two or more set the tempo.',
			options: [],
			callback: () => self.send('POST', tempoPath('tap')),
		},
		tempo_resync: {
			name: 'Tempo: resync the beat',
			description: 'Puts the beat here, keeping the tempo.',
			options: [],
			callback: () => self.send('POST', tempoPath('resync')),
		},
		tempo_double: {
			name: 'Tempo: double',
			options: [],
			callback: () => self.send('POST', tempoPath('double')),
		},
		tempo_halve: {
			name: 'Tempo: halve',
			options: [],
			callback: () => self.send('POST', tempoPath('halve')),
		},
		tempo_set: {
			name: 'Tempo: set the BPM',
			description: `Sets the beat clock’s tempo, keeping the beat where it is. ${BPM_RANGE.min}–${BPM_RANGE.max} BPM.`,
			options: [
				{
					type: 'textinput',
					id: 'bpm',
					label: 'BPM',
					default: '120',
					useVariables: true,
					tooltip: `A number from ${BPM_RANGE.min} to ${BPM_RANGE.max}, or a variable`,
				},
			],
			callback: async (action) => {
				const path = tempoPath('bpm', text(action.options.bpm))
				if (!path) {
					self.log(
						'warn',
						`“${text(action.options.bpm)}” isn’t a tempo Pulse takes (${BPM_RANGE.min}–${BPM_RANGE.max} BPM)`,
					)
					return
				}
				await self.send('POST', path)
			},
		},
	})
}
