# Material Audit

Every toolbar material is a product choice. Each material in `app/src/materials.ts` carries exactly two compact identity traits, and this doc documents each toolbar material's special interactions: distinct, player-visible sim reactions with other materials or states. The bar is 4-6 interaction roles per toolbar material; generated-only outcomes and the Eraser tool document 1-3. `npm run material:audit` fails when material definitions or this matrix drift. A material stays only when it earns that bar; overlapping materials get merged, demoted to generated-only, or removed.

## Decisions

| Material | Decision | Reason |
| --- | --- | --- |
| Eraser | Keep | Tool action, not a simulation material. |
| Wall | Specialize | Built barrier. Blocks flow, stains slowly, resists casual moss, radiates hearth warmth beside a live flame, exists for deliberate construction, and stays absolutely anchored — it never falls, so it is the only true fixed scaffold. |
| Stone | Specialize | Natural hard material. Blocks flow like wall, but weathers harder, condenses steam harder, hosts damp moss more readily, is produced by cooled lava/meteor impact, and slumps under gravity when left unsupported — the falling behavior that finally separates it from wall. |
| Sand | Keep | Falling powder with wet clumping and drying behavior, and the one that shows density best: it settles through a pond into the lake bed that turns to sandstone. |
| Water | Keep | Ordinary flowing hydration/cooling liquid. Blocked by oil. |
| Moonwater | Keep | Cosmic liquid. Stronger growth, cosmic flags, oil cleaning into stardust, and moonwater/meteor outcomes. |
| Smoke | Generated only | Dry fire vapor. Rises, fades, and soots wall, stone, and wood. Produced by fire; no longer a paint choice because its movement duplicates steam and it has one interaction. |
| Steam | Generated only | Wet heat vapor. Billows into soft puffs and rises, condenses on hard surfaces, and frosts near ice. Produced by water/heat play; no longer a paint choice for the same overlap reason. |
| Soil | Keep | Organic falling substrate that stores moisture and can green into moss. |
| Wood | Keep | Soft flammable substrate for moss/fungus, with damp and char states. |
| Fire | Keep | Short-lived heat source for drying, burning, steam, and smoke. |
| Lava | Keep | Slow hot liquid that ignites fuel and cools into stone. |
| Ice | Keep | Cold solid that freezes water, pauses life, and condenses steam to frost. |
| Moss | Keep | Surface colonizer. Spreads over damp substrates; does not bloom. |
| Seed | Keep | Rooting growth unit. Needs water plus soil or moss to produce generated flowers. |
| Flower | Generated only | Outcome of successful seeded growth; not selectable. |
| Glass | Generated only | Outcome of strong heat fusing dry sand; translucent pane, not selectable. |
| Ember | Generated only | Outcome of burning wood; glowing remains that cool into relightable char, not selectable. Its matrix row documents 3 roles to respect the generated cap, but see the note below — Ember carries more felt depth than that bar implies. |
| Pollen | Generated only | Motes released by mature flowers, tinted by the flower they came from; drift, settle, and pollinate flowers of their own kind, which set seeds; not selectable. |
| Stem | Generated only | Plant stalk grown from a rooted seed; climbs cell by cell and blooms a flower at its tip, not selectable. |
| Fungus | Keep | Decomposer. Rots wet seeds, overtakes old/wet moss, feeds on wood/soil and pushes up mushrooms while it does, sows a stardust fairy ring while cosmically charged, and finally collapses into soil once starved, so decay is no longer a dead end. |
| Oil | Keep | Floating smothering liquid. Blocks hydration, strips wet flags, burns readily (a spark is enough), and takes a firework sheen from stardust. |
| Stardust | Keep | Cosmic powder. Charges water, energizes life/soil/fungus, and produces visual sparkle. |
| Meteor | Keep | Falling cosmic heat. Impacts into stone/stardust/fire, reacts with moonwater, and streaks a fanning spark trail on the way down. |
| Rocket | Keep | Festival firework powder. Inert until any flame lights it, then it launches skyward and bursts into sparks. |
| Wellspring | Keep | Identity-drinking carved block. Absorbs the first touching source material and pours it back out from open faces forever; chilling it with ice reopens that identity so a misattuned spring can be re-taught. |
| Spark | Generated only | Firework spark thrown by a rocket burst; flies outward, droops, twinkles out, not selectable. |

## Interaction Matrix

| Material | Interaction roles | Coverage |
| --- | --- | --- |
| Eraser | [eraser.clears] Clears cells without adding state. | Browser smoke: `clear, save, and load update scene state`; not a simulation material. |
| Wall | [wall.blocks] Blocks flow as sealed construction; [wall.anchored] stays absolutely anchored where built and never falls, unlike natural stone; [wall.resists] resists casual moss crossing; [wall.stains] takes damp, soot, and frost stains; [wall.hearth] as hearth masonry it CONDUCTS a live flame's or hot ember's warmth one brick along the stonework — a brick is warm if it touches the flame or touches a brick that does — so the whole damp nook dries rather than the single brick the flame happens to touch, while frozen neighbours thaw only against a brick in actual contact, and nothing is ever ignited either way; [wall.crumbles] accumulated freeze-thaw stress cracks and crumbles it into stone. | Tests: `wall_stays_anchored_in_midair`, `only_moonwater_charged_moss_takes_a_wall`, `ice_frost_stresses_damp_hard_materials`, `hearth_wall_dries_and_thaws_its_nook`, `hearth_warmth_carries_along_masonry_but_thawing_needs_contact`, `hearth_warmth_does_not_jump_an_air_gap`, `accumulated_freeze_thaw_crumbles_wall_into_stone`, `first_thaw_keeps_wall_standing`. |
| Stone | [stone.blocks] Blocks flow as natural hard substrate; [stone.slumps] slumps straight down when left unsupported, so cliffs and crusts collapse while pillars, floors, and shelves hold; [stone.weathers] weathers and condenses harder than sealed wall; [stone.hosts] hosts damp moss colonization; [stone.born] born from cooled lava, shocked meteor, and crumbled wall; [stone.erodes] running water wears it into wet grains and carries them off, cutting a trough that deepens until the water it holds goes still — so a stream marks its bed rather than eating through it, a still pond wears only at its waterline and then holds, a basin keeps its shape instead of dissolving, and water with nowhere at all to go carves nothing. | Tests: `unsupported_stone_falls_straight_to_the_floor`, `supported_stone_holds_and_overhangs_drop_without_slipping`, `moss_colonizes_damp_stone`, `accumulated_freeze_thaw_crumbles_wall_into_stone`, `flowing_water_erodes_stone_and_carries_the_grain_off`, `still_water_with_nowhere_to_go_does_not_erode_stone`, `damp_stone_without_water_contact_never_erodes`, `a_fed_stream_wears_a_trough_and_then_holds`. |
| Sand | [sand.pours] Pours fast as dry powder, two cells per tick; [sand.clumps] clumps and slows when wet; [sand.drains] drains dry back to loose grains; [sand.vitrifies] strong heat fuses dry grains into glass; [sand.settles] sinks through water and oil to the bed, lifting the liquid above it, so sand poured into a pond silts it into a lake bed. | Tests: `sand_falls`, `dry_sand_falls_two_cells_when_clear`, `wet_sand_still_falls_slowly`, `water_wets_sand_into_clumps`, `lava_vitrifies_dry_sand_into_glass`, `every_grain_sinks_through_a_pond_and_lifts_it`, `sand_sinks_through_an_oil_film_and_the_water_under_it`. |
| Water | [water.flows] Flows and finds its level in seconds, throwing a faint mist wherever it moves — so a pour or a fountain gives a little to the air while a settled pond keeps every drop; [water.hydrates] hydrates soil, sand, and life; [water.quenches] quenches lava and shocks meteor into scorched stone; [water.boils] simmers, bubbles, and boils away to steam over sustained flame, and holds and spreads that heat, so a warmed pool melts the ice around it instead of freezing; [water.rinses] rinses soot from scorched wall and stone. | Tests: `water_spreads_when_blocked`, `moving_water_throws_mist_and_still_water_keeps_every_drop`, `rooted_seed_grows_a_stalk_that_blooms`, `water_quenches_lava_into_steam_and_stone`, `sustained_flame_simmers_then_boils_water`, `heat_spreads_through_water_and_is_conserved`, `water_holds_its_heat_between_chill_ticks`, `warm_water_gives_ice_its_heat_until_it_melts`, `water_rinses_soot_from_hard_surfaces`. |
| Moonwater | [moonwater.moves] Moves like water with supercharged growth; [moonwater.marks] marks touched cells cosmic; [moonwater.cleans] cleans oil into stardust; [moonwater.bursts] bursts meteor contact into stardust; [moonwater.freezes] freezes into cosmic ice. | Tests: `moonwater_cleans_oil_into_stardust`, `meteor_moonwater_contact_bursts_to_stardust`, `lava_cools_near_moonwater`; visual QA: `material-identity-showcase`. |
| Smoke | [smoke.rises] Rises and fades; [smoke.soots] soots hard surfaces. | Tests: `smoke_leaves_soot_instead_of_condensation`; source: `update_gas` owns rise/fade. |
| Steam | [steam.rises] Rises and fades, billowing into soft puffs the first time hot steam meets open air; [steam.condenses] condenses on hard surfaces; [steam.frosts] frosts near ice. | Tests: `steam_condenses_on_hard_surfaces`, `steam_frosts_against_ice`, `water_fire_creates_steam_glow_instead_of_instant_delete`, `hot_steam_billows_once_into_puffs_and_mist_does_not`, `a_puff_never_condenses_frosts_or_wets_and_an_ordinary_wisp_does`, `a_wisp_never_puffs_through_a_wall`; source: `update_gas` owns rise/fade, `billow` the puffs. |
| Soil | [soil.falls] Falls as organic substrate — including off the edge of a one-cell pedestal, which is why every planter fixture in the tests needs a floor wide enough to hold it; [soil.greens] stores moisture and greens into moss, except in ground a living seed is standing on — which neither greens on its own nor accepts moss spreading in from the side, and is released again once the seed dries out, so a watered bed no longer carpets over before anything can germinate; [soil.breathes] breathes a petrichor mist when watered after a long dry spell, venting from any open face so a pour from above does not sit on its own vent; [soil.roots] roots wet seeds for blooming; [soil.feeds] feeds fungus decomposition; [soil.reborn] reborn where a starved fungus collapses, closing the soil to moss to fungus to soil loop. | Tests: `watered_soil_greens_up`, `soil_under_a_rooted_seed_stays_soil`, `rooted_seed_grows_a_stalk_that_blooms`, `first_water_on_dry_soil_breathes_mist`, `a_starved_old_fungus_collapses_into_soil`; source: `update_soil` and `update_fungus` own substrate behavior. |
| Wood | [wood.burns] Burns through the wet, dry, ember, char arc instead of vanishing; [wood.steams] wet wood vents steam before igniting; [wood.hosts] hosts moss spread; [wood.feeds] feeds fungus digestion. | Tests: `heat_steams_wet_wood_before_burning`, `wood_ignites_into_ember_instead_of_bare_flame`; source: `update_moss` and `update_fungus` handle organic contact; visual QA: damp/char states. |
| Fire | [fire.ignites] Ignites fuel with per-material burn odds; [fire.dries] dries and scorches wet cells first, and the embers it leaves dry wet fuel the same way before it catches; [fire.softens] softens into steam against water; [fire.thaws] thaws frozen cells; [fire.vitrifies] vitrifies dry sand while young and hot. | Tests: `heat_dries_wet_growth_before_burning`, `water_fire_creates_steam_glow_instead_of_instant_delete`, `heat_steams_wet_wood_before_burning`, `wet_sand_takes_scorch_before_vitrifying`, `ember_dries_wet_fuel_before_lighting_it`, `ember_still_lights_dry_fuel`; source: `update_fire`, and the ember arm of `apply_reactions`. |
| Lava | [lava.flows] Flows slowly and thickly, heaping where it is poured and creeping down a slope, and ignites fuel; [lava.quenched] quenched by water into scorched stone; [lava.vitrifies] vitrifies dry sand into glass; [lava.scorches] dries, scorches, and thaws its neighbors; [lava.cools] cools into a stone crust on its own once its edges lose heat, and a deep pool sets from within. | Tests: `lava_cools_near_moonwater`, `water_quenches_lava_into_steam_and_stone`, `lava_vitrifies_dry_sand_into_glass`, `isolated_lava_crusts_into_stone_over_time`, `poured_lava_keeps_every_cell_while_it_spreads`, `water_never_deletes_the_lava_it_meets`, `a_deep_lava_pool_sets_into_stone_from_within`, `poured_lava_heaps_into_a_centred_dome_that_slumps`; source: `update_lava` owns movement. |
| Ice | [ice.freezes] Freezes nearby water no warmer than itself, and moonwater, while warmer water gives it heat until it melts; [ice.condenses] condenses steam into frost ice and takes the steam's heat, so a flood of hot steam melts it; [ice.stresses] frost-stresses stone and wall that hold water, while a dry rock or wall beside it stays bare; [ice.pauses] pauses life in frozen dormancy; [ice.melts] melts back to water near heat. | Tests: `ice_freezes_trapped_water`, `ice_freezes_water_only_once_it_is_as_cold_as_the_ice`, `one_cell_of_hot_water_cannot_melt_a_block_of_ice`, `steam_frost_brings_its_heat_into_the_ice`, `frozen_seed_waits_instead_of_blooming`, `ice_frost_stresses_damp_hard_materials`, `ice_leaves_dry_stone_and_wall_unfrosted`, `steam_frosts_against_ice`. |
| Moss | [moss.spreads] Spreads across damp soil and wood, and when well watered bursts across a narrow gap of air or water to seed a patch on the far side, which merely damp moss never crosses; [moss.colonizes] colonizes damp stone slowly, and a soaked wall only when moonwater has charged it — plain moss never takes a wall, however well fed; [moss.dew] beads with visible dew when freshly watered and sheds droplets from overhangs; [moss.overtaken] overtaken by fungus when old or wet; [moss.dries] dries and scorches before burning. | Tests: `moss_colonizes_damp_stone`, `well_watered_moss_spreads_in_a_burst`, `well_watered_moss_bursts_across_a_narrow_gap`, `damp_moss_never_crosses_a_gap_and_no_moss_crosses_a_wall`, `only_moonwater_charged_moss_takes_a_wall`, `saturated_moss_drips_dew`, `heat_dries_wet_growth_before_burning`; visual QA: `material-identity-showcase` dewy moss. |
| Seed | [seed.roots] Roots on soil, or in the moss carpet soil greens into, when wet, or on another rooted seed, so water soaking down a bed roots the whole bed and it sprouts from its surface instead of stranding every buried grain; [seed.germinates] germinates into a climbing stalk — but never in the shadow of a neighbouring plant, so a bed grows a spaced meadow instead of a solid wall — pushing up through open air or standing water and blooming at its tip, taller with cosmic feeding; [seed.settles] settles into the carpet when it lands wet on moss; [seed.rots] rots into fungus under decay pressure; [seed.dormant] waits dormant when frozen; [seed.smothered] smothered by oil coating. | Tests: `rooted_seed_grows_a_stalk_that_blooms`, `water_soaks_down_through_a_seed_bed`, `a_seed_bed_sprouts_from_its_surface`, `a_capped_seed_never_sprouts`, `growth_pushes_up_through_standing_water`, `cosmic_fed_seed_grows_a_taller_stalk`, `frozen_seed_waits_instead_of_blooming`, `fungus_can_rot_wet_seed`, `oil_blocks_plain_water_hydration`; source: `update_seed` owns the moss-settle path. |
| Flower | [flower.opens] Arrives as a single closed bud and unfurls petal by petal into a head up to 13 cells across, drawn in its own tones, as one of eight species chosen by the plant's variant — cornflower, poppy, daisy, sunflower, tulip, lavender, bluebell, cosmos — each with its own silhouette, hue and centre (a poppy's heart is near-black, a sunflower's disc is brown), opening through its own drifting pollen so a big head is never left one petal short, and holding it full for about three minutes, a bud waiting its turn while a neighbour's head is open so a watered bed blooms in two waves; [flower.pollen] spends its energy puffing pollen motes from any open face on the head's rim, more often when cosmic, and dulls toward grey as that energy runs out; [flower.wilts] sheds spent petals one at a time, each falling and lying in its flower's own colour, the ones nearest the crown drying on the stalk as a seed head. | Tests: `rooted_seed_grows_a_stalk_that_blooms`, `a_bud_opens_into_a_petal_crown` (asserts two variants grow different silhouettes), `the_tulip_opens_a_cup_and_the_bluebell_nods`, `a_lone_petal_never_opens_a_head_of_its_own`, `a_capped_bloom_still_puffs_pollen_from_its_rim`, `a_spent_petal_sheds_as_a_drifting_mote`, `a_shed_petal_is_marked_a_petal_of_its_species_while_it_drifts_and_after_it_lands`, `a_pollen_puff_is_never_marked_a_petal`, `a_shed_petal_that_sets_seed_never_sets_a_rooted_one`, `a_fresh_crown_holds_its_petals`, `a_head_still_holds_its_petals_two_minutes_after_opening`, `neighbouring_heads_take_turns_to_open`, `heads_out_of_reach_open_together`, `mature_flower_releases_pollen`, `the_middle_of_a_spent_flower_dries_on_the_stalk_and_the_rest_falls`, `a_watered_seed_head_drops_its_husk_and_blooms_again`, `a_seed_head_does_not_keep_its_neighbour_from_opening`, `a_seed_head_makes_no_pollen_and_is_not_pollinated`; visual QA: `material-identity-showcase` garden row; generated-only outcome. |
| Pollen | [pollen.drifts] Drifts down as motes tinted by their flower and settles where it lands; [pollen.seeds] pollinates: a mote that brushes a flower of its own kind is taken in, and the flower sets a seed that sails off on the breeze, twice as far as it drops, so a watered garden sows new plants of its own kinds beyond its own shade, and a moonlit flower sets a cosmic seed so its garden breeds true; [pollen.fades] fades quietly in the air. | Tests: `mature_flower_releases_pollen`, `pollen_brushing_a_flower_of_its_kind_sets_a_seed_that_glides_away`, `pollen_beside_a_flower_of_another_kind_sets_nothing`, `cosmic_flower_pollen_breeds_a_cosmic_seed`, `a_set_seed_waits_for_water_then_roots_in_moss`; visual QA: `material-identity-showcase`. |
| Stem | [stem.climbs] Climbs seven to ten cells from a rooted seed, unfurling a leaf at every third segment on alternating sides as it rises, the lower ones two cells long, and blooms a flower at its tip; [stem.footing] holds itself up on its own base or by clinging to a neighbouring stalk cell that has one, which is what keeps leaves attached while a severed stalk still collapses whole, bloom and all; [stem.burns] burns and freezes like living growth. | Tests: `rooted_seed_grows_a_stalk_that_blooms`, `a_climbing_stalk_unfurls_side_leaves`, `a_watered_seed_grows_a_seven_to_ten_cell_stalk_leafed_every_third_segment`, `a_leaf_rides_on_the_stalk_it_clings_to`, `a_two_cell_leaf_rides_its_stalk_and_falls_with_it`, `cut_stalk_segments_fall`, `a_cut_stalk_drops_its_bloom`; visual QA: `material-identity-showcase`. |
| Glass | [glass.forms] Forms as a translucent pane where strong heat fuses dry sand; [glass.beads] fogs with a field of micro-droplets streaked by clear runs, and beads steam back into water so a sealed glass terrarium keeps its moisture cycling; [glass.shatters] shatters back to sand under meteor impact, the crack running one pane-width past the strike so a smashed window collapses instead of chipping. | Tests: `lava_vitrifies_dry_sand_into_glass`, `meteor_impact_vitrifies_nearby_sand`, `meteor_impact_shatters_glass_to_sand`, `glass_dew_fogs_the_pane_and_beads_into_water`; visual QA: `material-identity-showcase`. |
| Ember | [ember.glows] Glows while hot and weakly spreads fire, and a burnt log smoulders on in glowing cracks; [ember.cools] cools into inert char that relights near heat; [ember.quenched] quenches wet under water with a hiss of steam, and running water washes crumbling cold char away with an inky murk. | Tests: `wood_ignites_into_ember_instead_of_bare_flame`, `a_painted_log_burns_down_to_glowing_cracks`, `ember_cools_into_inert_char`, `water_quenches_hot_ember`, `water_washes_cold_char_away`; visual QA: `material-identity-showcase`. |
| Fungus | [fungus.rots] Rots wet seeds; [fungus.overtakes] overtakes old or wet moss; [fungus.digests] digests wood and soil, and while it feeds pushes up mushrooms that open whole, stand about ninety seconds and rot back to soil; [fungus.cosmic] charges cosmic near stardust and moonwater, and a mushroom rising near a charged cell of the mat is the blue cone; [fungus.fairyring] a charged fungus occasionally sows a stardust grain where it would digest, spending the charge on that fairy-ring gift; [fungus.collapses] an ancient fungus with nothing edible left beside it collapses back into fresh soil. | Tests: `fungus_can_rot_wet_seed`, `a_feeding_fungus_mat_pushes_up_mushrooms_and_a_starved_one_does_not`, `a_mushroom_opens_its_whole_design_and_none_stands_near_another`, `a_mushroom_near_a_charged_mat_cell_is_the_blue_cone_and_one_further_off_is_not`, `a_mushroom_crumbles_to_soil_once_its_base_is_gone_and_stands_while_it_is_there`, `a_cosmic_fungus_sows_a_stardust_grain_as_it_digests`, `a_starved_old_fungus_collapses_into_soil`, `a_young_starved_fungus_holds_instead_of_collapsing`; source: `update_fungus` handles moss/wood/soil contact; visual QA: contact-colored states. |
| Oil | [oil.floats] Floats above water, sheets out both ways over oil, comes to rest on anything else and pools where it is poured — and only oil a spring poured fades, within about half a minute, so a spring keeps a lake the size of a water spring's while a poured slick keeps every drop; [oil.smothers] smothers what it coats: dries it, strips its wet state, and water cannot feed it through the slick, so a seed under oil never sprouts however it is watered; [oil.ignites] ignites readily near heat or a spark, so fireworks raining onto a slick or a meteor's tail brushing it set it alight; [oil.cleaned] cleaned into stardust by moonwater; [oil.sheen] stardust settling on a slick leaves a rainbow sheen that spreads through it, and a sheened slick burns like a firework, in the shell's colours, throwing sparks upward. | Tests: `oil_rises_above_water`, `poured_oil_keeps_every_cell_and_rests_as_a_sheet_spread_both_ways`, `a_pour_on_a_wide_floor_spreads_evenly_both_ways`, `oil_on_oil_runs_along_it_but_oil_on_a_floor_does_not_skate`, `spring_oil_fades_and_poured_oil_does_not`, `an_oil_spring_marks_its_oil_and_holds_a_lake_rather_than_flooding`, `oil_blocks_plain_water_hydration`, `moonwater_cleans_oil_into_stardust`, `a_spark_resting_on_oil_sets_it_alight`, `a_spark_beside_wood_does_not_light_it`, `stardust_leaves_a_sheen_that_spreads_through_the_slick_and_stays`, `a_slick_with_no_stardust_stays_plain`, `a_sheened_slick_burns_like_a_firework`, `a_plain_slick_burns_plain_and_throws_nothing`; source: `update_oil` owns burn readiness. |
| Stardust | [stardust.charges] Charges water into moonwater, whose violet sinks through a pond in wisps like ink and stops when it is spent; [stardust.energizes] energizes life, soil, and fungus with cosmic marks; [stardust.snuffs] snuffs fire into sparkle bursts; [stardust.etches] etches constellation marks onto stone and wall; [stardust.melts] melts away on lava, so the dust of a shower never gets down a splash's hole to green the bed of the pool and burn the garden. | Tests: `stardust_charges_water_into_moonwater`, `ink_sinks_through_a_pond_and_spends_itself`, `a_grain_of_stardust_gives_only_the_ink_it_has`, `stardust_snuffs_fire_into_sparkle`, `stardust_etches_constellations_on_stone`, `stardust_melts_on_lava_and_nowhere_else`, `a_shower_on_lava_dug_in_soil_leaves_the_garden_standing`; visual QA: `material-identity-showcase`. |
| Meteor | [meteor.falls] Falls as impact heat, a dab stringing out into a shower that reaches the ground; [meteor.impacts] impacts into stone, stardust, and a fire ring, and shakes petals and pollen loose from the flowers beside it, and seeds out of the dry seed heads, which fly away from the rock, and digs a dent in sand and throws the sand up and outward, and cracks ice and sends splinters of it skating away, and throws a pond up in a crown and then a jet, and throws glowing blobs out of a pool of lava, however thin, which melt back in; [meteor.shocked] shocked into scorched stone by water; [meteor.bursts] bursts into stardust against moonwater; [meteor.vitrifies] vitrifies nearby sand on impact, at the bottom of the dent where it digs one; [meteor.trail] sheds a spark trail that fans down and out as it falls, so a shower streaks a glittering cone and can light rocket fuses and oil it passes. | Tests: `water_shocks_meteor_into_steam_and_stone`, `meteor_moonwater_contact_bursts_to_stardust`, `meteor_impact_vitrifies_nearby_sand`, `a_falling_meteor_streaks_a_spark_trail`, `a_meteor_trail_fans_down_and_out`, `a_meteor_shower_comes_down`, `a_landing_shakes_petals_and_pollen_off_the_flowers_beside_it`, `a_thick_wall_shelters_a_flower_from_a_landing_and_a_pebble_does_not`, `shaken_pollen_rises_hangs_and_then_blows_away`, `a_rock_falls_through_pollen_and_lands_on_the_ground`, `a_landing_flings_the_seeds_out_of_a_dry_head_from_the_outside_in`, `a_landing_gets_no_seed_from_a_head_it_cannot_reach`, `a_flung_seed_arcs_away_and_lands_an_ordinary_seed`, `a_landing_on_sand_digs_a_dent_with_a_rim`, `thrown_sand_splashes_up_and_then_hops_outward`, `no_grain_is_lost_while_it_flies`, `a_stone_path_shelters_the_sand_under_it_and_a_pebble_does_not`, `the_heat_fuses_the_floor_of_the_dent_and_none_of_it_hangs`, `a_landing_on_ice_cracks_it_and_sends_the_splinters_skating_away`, `the_cracks_race_out_before_the_ice_gives_way_along_them`, `rocks_that_land_together_share_one_star`, `a_splinter_skates_slower_and_slower_and_is_ice_again_where_it_stops`, `off_the_ice_a_splinter_grates_to_a_stop_and_melts`, `what_stands_on_ice_holds_it_and_a_pebble_does_not`, `a_landing_in_a_pond_throws_up_a_crown_and_then_a_jet`, `a_shower_makes_one_bigger_splash`, `only_a_meteor_in_a_real_pond_makes_a_splash`, `a_splash_makes_nothing_and_loses_nothing`, `dust_that_falls_in_the_hole_floats_up_and_the_pond_lies_flat_again`, `a_landing_in_lava_throws_up_blobs_and_then_a_big_one`, `only_a_meteor_in_a_pool_of_lava_makes_a_splash`, `thinner_lava_throws_a_smaller_splash`, `a_lava_splash_makes_nothing_and_loses_nothing`, `thrown_lava_touches_nothing_on_its_way`, `a_splash_leaves_its_pool_the_lava_it_had`, `a_splash_takes_no_lava_from_the_pool_beside_it`, `thrown_lava_lands_as_rock_outside_the_pool`, `a_blob_dug_up_again_keeps_to_its_new_splash`, `a_blob_back_in_the_pool_melts_in_slowly`, `a_splash_fits_the_pool_it_is_in`, `a_blob_goes_whole_or_not_at_all`, `a_splash_is_not_dug_from_under_the_other_liquid`, `two_landings_at_once_throw_two_splashes`, `a_meteor_falls_through_thrown_lava`, `a_splash_lifts_loose_pebbles_and_leaves_a_new_floor`, `a_pool_struck_again_and_again_stays_a_pool`; source: `update_meteor` owns fall and impact heat. |
| Rocket | [rocket.falls] Falls and piles as inert powder so charges and fuse lines can be laid calmly; [rocket.lights] any flame (fire, lava, hot ember) lights its fuse instead of burning it in place, and a meteor lights it as a star rocket: the star runs through the whole charge, and a star shell blooms half as wide again in violet starlight and burns out into a rain of stardust; [rocket.climbs] a lit grain climbs fast with sway and a glittering smoke trail, shoving straight up through its own charge — unlit powder, the flame that lit it, the trail of the grain ahead — so a lit pile goes up as a volley instead of bursting where it lies; [rocket.fuses] a lit grain lights the unlit powder it touches, so a whole charge goes up and a line of powder lit at one end burns its length as a wave of launches, while a wide gap of air stops it — though a grain bursting low beside the gap, under a ledge or a ceiling, can relight the far side; [rocket.bursts] bursts at fuse end or against a ceiling — anything but its own charge — into a multicolor firework shell of sparks plus stardust, chain-lighting neighboring powder. | Tests: `rocket_powder_falls_inert_without_flame`, `flame_launches_rocket_skyward`, `lit_rocket_bursts_into_sparks_and_stardust`, `rocket_burst_blooms_a_spark_shell_that_fades`, `rocket_bursts_when_it_hits_a_ceiling`, `a_lit_grain_shoves_up_through_its_own_powder_and_flame`, `a_following_grain_climbs_through_the_trail_of_the_one_ahead`, `a_lit_grain_still_bursts_under_sand`, `a_lit_grain_lights_the_powder_it_touches`, `a_lit_grain_does_not_light_powder_it_is_not_touching`, `a_meteor_lights_fireworks_as_star_shells_that_rain_stardust`, `a_star_shell_blooms_wider_than_a_plain_one`; source: `update_rocket` owns flight, `burst_rocket` owns the burst. |
| Spark | [spark.flies] Flies outward from a rocket burst then droops and fades, twinkling in firework hues and casting warm light; [spark.lights] reaching rocket powder during its outward flight lights its fuse, and any spark touching oil sets the slick alight; [spark.hisses] hisses out into a wisp of steam when it meets water, so fireworks sizzle over a pond. | Tests: `rocket_burst_blooms_a_spark_shell_that_fades`, `spark_hisses_into_steam_on_water`; source: `update_spark` owns expansion, droop, and fade. |
| Wellspring | [wellspring.drinks] Drinks the identity of the first source material that touches it, consuming that cell with a rune-glow attunement; [wellspring.pours] endlessly pours the remembered material, pushing up through its own pool rather than choking once its faces are submerged; [wellspring.blocks] blocks flow like sealed construction while dormant or between pours; [wellspring.stilled] nearby ice stills the spring until the cold is removed; [wellspring.reattune] a spring held under that chill drinks the first NEW source that touches it, never its own pool, holds the lesson while the ice does and spreads it through the whole attuned spring, so a first-touch misattunement can be re-taught instead of being permanent. | Tests: `wellspring_drinks_first_touch_identity`, `attuned_wellspring_emits_its_material`, `unattuned_wellspring_stays_dormant`, `ice_stills_the_spring`, `ice_lets_a_wellspring_be_reattuned`, `a_chilled_spring_ignores_its_own_pool_and_keeps_the_new_lesson`, `a_lesson_spreads_through_the_attuned_spring_but_not_its_dormant_core`, `a_freshly_taught_spring_chilled_again_does_not_relearn_its_old_pool`, `a_lesson_held_under_ice_survives_a_save_and_reload`, `an_unchilled_spring_keeps_its_first_identity`; source: the wellspring arm in `apply_reactions` owns absorb and emit. |

## Current Cuts

Smoke and Steam left the toolbar in the element depth pass: they share the same gas movement, each had only one or two interactions, and both appear naturally from fire and water play. They remain full simulation materials and generated outcomes, like Flower. Earlier passes preferred specialization:

- Wall and stone are no longer equal hard blocks. Wall is sealed construction that stays absolutely anchored; stone is natural, weatherable substrate that slumps under gravity when undermined. That falling-vs-fixed split is the decisive separator between them.
- Smoke and steam stayed distinct as sim materials. Smoke soots; steam condenses and frosts.
- Moss and seed remain separate. Moss is surface spread; seed is rooted bloom.
- Water and moonwater remain separate. Water is practical hydration/cooling; moonwater is cosmic transformation.
- Fungus remains separate from moss because it is decay pressure, not carpet growth, and now has explicit contact-colored role states.

## Night lights (the glow layer)

Some materials also paint into the additive glow layer, and for several of them the
glow is **state-gated**, so the light itself is information rather than decoration:
an attuned wellspring glows in the hue of the material it remembers while a dormant
one stays dark; a lit rocket grain glows while inert powder does not; freshly fused
glass blooms with the vitrify flash and fades to an unlit pane by age 70; stardust-
etched stone carries a faint starfield. Sources (fire, lava, meteor, spark, ember)
dominate that layer by design — anything merely *lit by* a source, steam above all,
must stay well under them, or a kettle outshines its own flame. `hasGlow` takes full
cell state deliberately: defaulting energy/age would fail open and light everything.

## A clause that changed its promise

`stone.erodes` was reworded in place, keeping its id, and that is the one drift the coverage
gate explicitly cannot catch — so it is written down here instead.

It used to read "sustained soaking by water slowly erodes it into wet sand", and it did
exactly that and nothing more: the grain stayed where the stone had been, formed a one-cell
sand skin over the rock, and the water never touched stone again. Measured on a spring
pouring across a stone lip, the whole rule delivered **21 cells by tick 8,000 and not one
more in the following 12,000**, with no stone left either saturated or in contact with
water. A stream that cannot deepen its own channel is a stain, not erosion.

The rule now says running water CARRIES the grain off — the water advances into the cell the
stone gave up — and it is gated on the water having somewhere to go. Both halves matter. The
first lets a channel deepen; the second protects what a player built, because eroding on
contact alone took a stone bowl holding standing water from 169 stone cells to 45 in 20,000
ticks. A pond now wears only its waterline, and a **wall** basin is untouched at any depth,
which is the Wall/Stone split doing exactly the job it was created for.

**"Still water carves nothing" is too strong and the first draft of this section said it.**
The gate is *water with an empty neighbour*, which is a proxy for flow, not a proof of it —
and the surface of an OPEN pond has air above it, so it qualifies. That is why a stone bowl
still loses its waterline (169 → 146) before it holds. Only water with no empty neighbour at
all — sealed, or deep inside a body — is exempt outright.
`an_open_stone_pond_wears_its_waterline_and_then_holds` is the test that pins the real
behaviour, because the sealed-pocket test cannot reach it.

**It has now been reworded a second time, for the opposite reason, and the id was kept
again.** The strengthened rule carries the grain off so a channel *can* deepen, and the
clause said it does. At PLAYER scale it does not. Measured on a solid boulder of 1,169 stone
cells with a wellspring pouring onto it for 20,000 ticks — about five and a half minutes of
play — **38 cells wear, 3%, and the silhouette does not change**: what forms is a shallow
dish, rimmed with tan grain, holding a puddle. With the water sheeting sideways across a
solid lip instead, 55 of 1,074, 5%. Both stop dead rather than slowing.

The mechanism is measured, not inferred. At the plateau all **41** stone cells still touching
water are fully saturated — the saturation gate is wide open — and **zero** pass the flow
gate. The trough the water cuts fills with the water that cut it, that water no longer has an
empty neighbour, and the rock protects itself with its own puddle. This is *not* the old
sand-skin failure wearing a new coat: only 3 stone cells were capped by sand.

The behaviour is right and the claim was wrong, so the claim moved. A stream should mark its
bed, not eat the build — unbounded erosion already dissolved a basin from 169 cells to 45
once. `a_fed_stream_wears_a_trough_and_then_holds` pins it now, at both ends: a trough must
appear, and it must then settle.

**Why no gate caught it is worth more than the fix.** `interaction:audit` certified
`stone.erodes` on a 30x26 board with a radius-3 stone blob — about 29 cells — so 19 eroded
cells was most of the rock and scored a dramatic 19 cells at contrast 178. The rule was being
certified on a pebble. (That scene has since moved to the real 220x140 board with a
default-brush boulder: once water stopped vanishing, a spring in a 30x26 box drowned the rock
in its own lake before it could wear, so the small board stopped being able to show erosion
at all. See `docs/VISUAL_PIPELINE.md`, the water budget.) That is not a bug in the audit: its floors ask *is this visible*,
which is a genuinely different question from *does it do what the clause says*. Only the
second one was false, and nothing was asking it.

The interaction audit measures the difference: first fires at tick **44** rather than 434,
touches **19** cells rather than 4, at contrast **178** rather than 97.

## The one rule the tray has to say out loud

Every other interaction in this matrix is reachable by putting two materials together and
watching. `wellspring.reattune` is not, and the interaction audit measures why: it first
fires at tick **1500**, touches **4** cells (the floor), and is on screen for **50** ticks —
the only interaction in the game that lands in three of the audit's four bottom-twelve
lists. The chain is chill the spring, clear the old source off its faces, then present a
new one, and nothing in play points at any of it.

**The ritual recorded here was wrong, and it made the rule sound worse than it is.** This
section used to describe a three-step chain — chill the spring, clear the old source off its
faces, then present a new one — and the middle step is not needed. Measured from a pooled,
attuned spring: dropping the new material on it with no ice never works (correct, that is
`an_unchilled_spring_keeps_its_first_identity`), but **ice beside it and the new material on
top re-teaches it in 121 ticks — two gestures, about six seconds**, with its own pool still all
around it. The audit's "first fires at tick 1500" is its script's own schedule, not the
rule's cost: that check simply does not start offering a new source until then.

**And those two gestures were measured on the wrong thing.** What switched after 121 ticks was
a cell's remembered material, and it switched BACK a tick or two later. A chilled spring drank
the first source touching it every tick, and a spring sits in its own pool, so it drank the
sand and then its own water again. On the 220x140 board at the default brush (a water spring,
ice beside it, sand dropped on top, the ice then cleared) it poured only water on 2 seeds of 3,
and a trickle of sand from 2 of its 28 cells on the third. The interaction audit never saw it:
its witness was "sand that appeared", and it passed 32 of 32 with no spring painted at all.

So on 2026-10-01 the owner had the rule made to stick. A chilled spring now ignores the
material it already pours, so its pool cannot talk it back. The first new material latches as a
lesson, and the lesson spreads through every attuned cell; the dormant core still never learns.
The lesson is held until the ice is gone and for about 30 seconds after. Letting go at once was
a second relapse: a pool still freezing outward chilled a freed cell again, and to a sand spring
the old water then counted as new. On the same board the spring now ends on sand on 18 of 18
seeds, including sand dropped a quarter-second after the ice, which relapsed on 2-4 seeds of 6
before the hold. Adversarial review then found the lesson stopping at any cell that already
remembered its material, which a spring partly taught by an earlier offering has; it now relays
through them, taking up only a fresh lesson so the latch still clears once the ice is gone. Two
DIFFERENT materials offered at opposite ends at the same moment split the spring between them,
and that is left as it is: the offering was ambiguous, and nothing in play has shown it.
While the ice is still there, the spring shows what it learned: the learned
look is a fourth rune state (see docs/decisions/0003-wellspring-states.md). That matters because a water spring's
pool usually freezes solid around it, so it stays chilled until the player clears or melts it.

So the problem was never that the interaction is fiddly. It is that nothing in play suggests
trying it, and the two channels that could say so were both dismissed too early.

Field notes were the first dismissal. That module fires on a rise in the count of a
**generated kind**, and re-attunement changes a cell's remembered material, so no count moves
and nothing could fire. A note rule may now carry a `when` predicate instead — a STATE rather
than a new kind — and `wellspring.listens` fires the moment ice touches a spring, which is
exactly when the player can act on it. It is deliberately not brush-guarded, unlike the
module's other paintable exceptions: the guard exists so a note is never about the player's
own brushwork, and the player did paint that ice, but the note is about what the SPRING did
in response and guarding it would suppress the one teachable instant it exists for. It is
also the only note that teaches rather than observes, which is a departure worth watching.
`npm run test:field-notes` drives the real sim from painted materials and fails if it goes
silent.

**Leaving it unguarded was weighed and confirmed, so here is what to know before changing
it.** The guard keys on `rule.kind`, which for this note is Wellspring — so adding
`wellspring.listens` to `BRUSH_GUARDED` would suppress it when the player recently painted a
SPRING, not when they painted ice. That is not what "brush-guard this note" sounds like, and
it is the mistake to avoid: guarding on ice needs a small change, not a set entry.

The deciding evidence was that ice reaches a spring without anyone painting it. The
snow-window room drops Ice as settling weather, placed at `y: surface - 1` — directly on top
of whatever stands in a column — so a spring that tops its column gets frosted and stops
pouring on its own. Verified end to end: one settled speck on an exposed spring's crown, and
the note fires. That is the most baffling thing this element can do to a player, and this note
is the only thing in the game that explains it. An ice-keyed guard would suppress the
deliberate path and leave mostly this one, which is a different feature rather than a
restoration.

The cost of being wrong is one sentence that never repeats, since the ledger fires each note
once ever. If it ever reads as stating the obvious, key a guard on **Ice**.

So this one is signposted in the **tray copy**, which is the game's existing channel for
"what does this do" and reaches a player before they experiment rather than after. The
Wellspring description used to end with "pours it back out **forever**", which actively
taught that attunement is permanent — the copy was arguing against the rule. Both halves of
the pair now name it, since either material can be the one in hand.

That is a weak channel and worth being honest about: it is a hover title, so it raises this
from unfindable to findable-by-a-curious-player, not to something everyone meets. What
carries the rest is the renderer — a dormant spring is findable in a stone wall now, and the
chilled state has a rune of its own, so a player who tries it gets confirmation.

## Eleven attunements, four fountains

The wellspring is the only element whose value MULTIPLIES with the rest of the roster: eleven
attunable sources, so eleven machines from one block. Nobody had ever checked whether all
eleven are worth building. Measured at the default brush on an open board, 4,000 ticks, with
the source verified as drunk (`shell 27/48` in every case, which is the per-cell attunement
recorded in `docs/decisions/0003-wellspring-states.md`):

| attunement | its own material | what else it puts in the world |
| --- | --- | --- |
| Sand / Soil / Rocket | 3,504 each | nothing |
| Lava | 907 | 59 stone |
| Fire | 33 | **474 smoke** |
| Oil | 220 | nothing |
| Seed | 108 | nothing |
| Stardust | 86 | nothing |
| Water / Moonwater | 2,126 each | mist |
| Meteor | **0** | 42 stone, 6 stardust |

**As fountains they collapse into about four behaviours**, not eleven. Sand, soil and rocket
are mechanically the SAME machine — all three saturate at exactly 3,504 cells and make nothing
else, because all three are powders that pile until the spring entombs itself. Water and
moonwater are identical too, because they move identically. (Their row was 65 apiece when
this table was first measured; on the 220x140 board a default-brush spring held ~263 under
the old accidental water sink, and since moving water began throwing mist (the water
budget, in docs/VISUAL_PIPELINE.md) it settles into a lake of ~2,200 cells — the water-row
numbers are that, remeasured.) The variety in this
element is real but it does not live in the pour: it lives in what the material does after it
lands. A rocket dune is inert until a flame reaches it, a soil dune grows things, a sand dune
vitrifies. That is worth knowing before anyone tries to make the eleven "feel more different"
by changing the spring — the spring is not where the difference is.

**Two of the eleven do something nobody would predict from the tray**, and they are the most
interesting things here. A **meteor** spring pours zero meteors: they impact the instant they
land, so what it actually builds is stone and stardust — a slow terrain machine wearing a
falling-rock label. A **fire** spring is really a smoke machine, 474 smoke against 33 fire,
because fire is the shortest-lived material in the game and the spring's visible output is
mostly its byproduct. Both are good toys. Neither is discoverable from "drinks the first
source material that touches it".

One fixture trap, since it cost two wrong results here: **fire RISES**, so a fire source
painted above a spring escapes upward and the block never drinks. Every source has to be
placed touching, and attunement has to be verified rather than assumed — a first run reported
the fire fountain as producing literally nothing, which was the fixture, not the rule.

## Why the slow world is not in the matrix

Three rules run only between sessions: cold char settles into soil, a spent seed head
sows a seed into the bed beside it, and a flooded sand bed compacts into sandstone. All
three change materials, so they look like matrix candidates, and they are deliberately not.
Sandstone in particular would have landed on Stone, Sand and Water — every one of them at
its cap — which is the practical tell repeated below.

The matrix documents what a player can **do** — reactions they can set up, watch, and
learn from. The slow world is the opposite by construction: it never runs while anyone
is watching, so it cannot be demonstrated, discovered mid-play, or made into an
interaction-audit check, which starts from painted materials and ticks forward.

The practical tell is that its natural homes are all full anyway. Ember, Flower and
Soil are each at their documented cap, so filing these rules there would have meant
either breaking the caps or rewording an existing clause into a different promise while
keeping its id — the one drift the coverage gate explicitly cannot catch. Instead the
slow world has its own gate, `npm run slow-world:audit`, which measures the thing the
matrix could not: whether an absence is visible when you come back.

## Fire and Lava share three roles, and it does not matter

Read as clause lists these two look redundant: both ignite fuel, both vitrify dry sand, both
dry/scorch/thaw their neighbours. Three of five roles each. That gets re-raised every time
somebody audits the roster, so here is the measurement that settles it.

Equal bodies — 38 cells of each on a wall shelf, no fuel, nothing to react with, so the only
thing measured is what each one *is*:

| | lasts | leaves behind |
| --- | --- | --- |
| Fire | **61 ticks** | nothing |
| Lava | **485 ticks** | 8 cells of stone |

And on an identical log pile: fire eats through the wood by tick 79 and is out by 86. Lava
eats the same wood by tick **11**, seven times faster, and is still burning at 445 — after
which it has also left stone and glass that fire never made.

So every measurable thing about them differs by five to eight times, and only one of the two
permanently changes the map. **Fire is a match; lava is terrain.** The shared clauses
describe overlapping *capabilities*, which is not the same as a shared role — the same is
true of the five things in this game that spread fire (fire, lava, ember, meteor, spark),
and each of those is a different delivery: a struck flame, a slow flood, banked residue, an
impact from above, a thrown mote. Variety in how a verb is delivered is the point.

One genuine inconsistency, worth naming rather than churning: Fire documents `fire.dries`
and `fire.thaws` as two clauses while Lava bundles the identical mechanism into one
(`lava.scorches`). That is one idea counted twice on one side, and it flatters Fire's role
count by one. It is left alone because both Fire clauses carry their own covered ids and
their own audit checks, and deleting a covered id to tidy a tally is churn for no player.

## A note on Ember's documented depth

Ember's interaction row lists 3 roles because generated-only materials are capped at
1-3, but in play it carries five distinct felt beats: glow-spread, cool-to-char,
relight near heat, quench under water, and char-wash by running water. That is
deliberate — Ember exceeds the generated bar in depth while staying unpaintable,
because it is earned by burning wood rather than chosen from the tray. If a 20th
toolbar slot is ever wanted, a paintable **Char/Coal** is the strongest candidate:
slow, banked hearth heat that is honestly distinct from Fire's flash and Lava's
flood, and it would give Ember's best beats a deliberate home in the tray.

## Future Removal Triggers

Remove or merge a material when one of these becomes true:

- It has no unique simulation rule.
- It has no unique visual state beyond palette.
- It is only a generated outcome but still appears in the toolbar.
- It can be represented as a state flag on another material without losing a user decision.

Likely future review targets:

- Meteor: keep only if falling impact remains fun and readable.
- Wall: the Wall/stone overlap is now settled by stone gravity (wall is the only fixed scaffold; stone slumps), so a downgrade is no longer on the table unless that split is removed.
