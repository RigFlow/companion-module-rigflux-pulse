import { showItems } from './pulse.js'

/**
 * The fixed variables, plus one per timer and prop in the loaded show.
 * @param {import('./main.js').default} self
 */
export function UpdateVariableDefinitions(self) {
	/** @type {Record<string, { name: string }>} */
	const definitions = {
		show_name: { name: 'Show name' },
		live_cue_number: { name: 'Live cue number' },
		live_cue_name: { name: 'Live cue name' },
		next_cue_number: { name: 'Next cue number' },
		next_cue_name: { name: 'Next cue name' },
		is_leader: { name: 'Engine is leading (false on a standby)' },
		missing_assets: { name: 'Missing media files' },
		unresolvable_assets: { name: 'Media files that can’t be found at all' },
		missing_devices: { name: 'Devices the show needs that the engine doesn’t have' },
		live_cue_type: { name: 'Live cue type (look, fade, group, wait, memo, stop, pause, resume, goto…)' },
		next_cue_type: { name: 'Next cue type' },
		stage_message: { name: 'Stage message' },
		active_look: { name: 'Active look (empty for the show’s own routing)' },
		announcement_cue: { name: 'Announcement cue number (empty when none)' },
		cleared: { name: 'Layers cleared until the next cue (slide, media, audio)' },
		live_cue_elapsed: { name: 'Time since the live cue fired (M:SS)' },
		live_cue_elapsed_seconds: { name: 'Seconds since the live cue fired' },
		media_remaining: { name: 'Time left on the live cue’s video (M:SS)' },
		media_remaining_seconds: { name: 'Seconds left on the live cue’s video' },
		media_position: { name: 'Position in the live cue’s video (M:SS)' },
		media_duration: { name: 'Length of the live cue’s video (M:SS)' },
		is_paused: { name: 'A Pause has frozen something on screen' },
		live_cue_notes: { name: 'Live cue’s notes' },
		next_cue_notes: { name: 'Next cue’s notes' },
		tempo_bpm: { name: 'Tempo of the beat clock (BPM, to 0.1)' },
		tempo_midi_clock: { name: 'MIDI source the tempo follows (empty when tapped or typed)' },
	}
	const { timers, props, lists, targetSets, stageScreens } = showItems(self.state)
	for (const set of targetSets) {
		definitions[`set_${set.id}_fg_cue`] = { name: `Target set “${set.name}”: cue on its foreground` }
		definitions[`set_${set.id}_bg_cue`] = { name: `Target set “${set.name}”: cue on its background` }
	}
	for (const screen of stageScreens) {
		definitions[`stage_${screen.id}_layout`] = { name: `Stage screen “${screen.name}”: its layout` }
	}
	for (const list of lists) {
		definitions[`list_${list.id}_cue`] = { name: `List “${list.name}”: its cue number` }
		definitions[`list_${list.id}_cue_name`] = { name: `List “${list.name}”: its cue name` }
	}
	for (const timer of timers) {
		definitions[`timer_${timer.id}`] = { name: `Timer: ${timer.name}` }
		definitions[`timer_${timer.id}_seconds`] = { name: `Timer: ${timer.name} (seconds)` }
	}
	for (const prop of props) definitions[`prop_${prop.id}`] = { name: `Prop is showing: ${prop.name}` }
	self.setVariableDefinitions(definitions)
}
