F="sim/src/tests.rs"; s=open(F).read()
def r(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
def fn(head,name,new):
    "Replace a test, its doc comment included."
    global s
    k=s.index(f"\nfn {name}()"); i=s.rindex(head,0,k); j=s.index("\n}\n",k)+3; s=s[:i]+new+s[j:]
r("beat: 6, lava: false, reach","beat: 6, lava: false, size: 0, reach")
r("lava: true, reach: [6, 6]","lava: true, size: LAVA_ROCK, reach: [6, 6]")
r("beat: 4, lava, reach: [57, 57]","beat: 4, lava, size: LAVA_ROCK, reach: [57, 57]")
fn("/// Lava four deep and a crack","only_a_meteor_in_a_real_pool_of_lava_makes_a_splash","""/// However thin the lava is, a rock in it splashes. A crack three wide holds no crown, and nothing else that falls
/// in throws any up.
#[test]
fn only_a_meteor_in_a_pool_of_lava_makes_a_splash() {
    for (what, deep, wide, splashes) in [("one deep", 1, 100, true), ("three wide", 20, 2, false), ("five wide", 20, 4, true), ("a pool", 5, 100, true)] {
        for falls in [Material::Meteor, Material::Stone, Material::Sand] {
            let mut u = lava_pool(5, deep, wide);
            set_cell(&mut u, 60, 58, falls);
            let mut splashed = false;
            for _ in 0..60 {
                u.tick();
                splashed |= !u.splashes.is_empty() || !in_the_air(&u).is_empty();
            }
            assert_eq!(splashed, falls == Material::Meteor && splashes, "{falls:?} into {what}");
        }
    }
}

/// A splash is as big as its pool is deep, up to what the rocks can throw.
#[test]
fn thinner_lava_throws_a_smaller_splash() {
    for shower in [false, true] {
        let mut before = (0, 0);
        for deep in 1..=8 {
            let mut u = lava_pool(4, deep, 100);
            if shower {
                u.paint(60, 20, 4, Material::Meteor as u8, 55);
            } else {
                set_cell(&mut u, 60, 58, Material::Meteor);
            }
            let (mut most, mut high, mut size) = (0, 0, 0);
            for _ in 0..200 {
                u.tick();
                let air = in_the_air(&u);
                (most, high) = (most.max(air.len()), high.max(air.iter().map(|a| a.1).max().unwrap_or(0)));
                size = size.max(u.splashes.iter().map(|splash| splash.size).max().unwrap_or(0));
            }
            let what = format!("{deep} deep, shower {shower}: {most} up, {high} high, size {size}, after {before:?}");
            assert_eq!(size, (deep as i32).min(if shower { LAVA_SHOWER } else { LAVA_ROCK }), "{what}");
            if deep as i32 <= size {
                assert!(high > before.1 && (most > before.0 || deep == 2), "{what}");
            }
            before = (most, high);
        }
    }
}

""".rstrip("\n")+"\n")
fn("/// On the bank it is rock","thrown_lava_lands_as_rock_outside_the_pool","""/// A splash comes down inside its pool, however small that is, and costs it next to nothing: no lava on the bank and
/// no rock.
#[test]
fn a_splash_leaves_its_pool_the_lava_it_had() {
    for (deep, wide) in [(1, 8), (1, 40), (2, 24), (3, 14), (3, 40), (5, 8), (6, 24), (10, 4), (10, 8), (10, 20), (10, 36), (10, 90)] {
        for shower in [false, true] {
            let mut lost = 0;
            for seed in 1..=4 {
                let run = |struck: bool| {
                    let mut u = lava_pool(seed, deep, wide);
                    if struck && shower {
                        u.paint(60, 20, 4, Material::Meteor as u8, 55);
                    } else if struck {
                        set_cell(&mut u, 60, 58, Material::Meteor);
                    }
                    for tick in 0..200 {
                        u.tick();
                        let bank = |i: usize| ((i % 120) as i32 - 60).abs() > wide as i32 / 2;
                        let out = u.cells.iter().enumerate().find(|(i, c)| c.kind == Material::Lava as u8 && !is_airborne(**c) && bank(*i));
                        assert!(out.is_none(), "seed {seed}, {deep} deep, {wide} wide, shower {shower}, tick {tick}: lava on the bank");
                    }
                    let rock = u.cells.iter().filter(|c| c.kind == Material::Stone as u8 && c.flags & FLAG_SCORCHED != 0).count();
                    (count_kind(&u, Material::Lava) as i32, rock)
                };
                let ((calm, _), (kept, rock)) = (run(false), run(true));
                assert!(rock <= 3, "seed {seed}, {deep} deep, {wide} wide, shower {shower}: {rock} cells came down as rock");
                lost += calm - kept;
            }
            assert!(lost <= 8, "{deep} deep, {wide} wide, shower {shower}: four splashes cost {lost} cells of lava");
        }
    }
}

/// Lava that comes down on anything else is rock with a scorched skin: on a shelf over the pool, or on the bank with
/// its splash forgotten, as when a saved board is opened again.
#[test]
fn thrown_lava_lands_as_rock_outside_the_pool() {
    for shelf in [true, false] {
        let mut scorched = 0;
        for seed in 1..=8 {
            let mut u = lava_pool(seed, 10, if shelf { 90 } else { 20 });
            for x in 78..100 {
                if shelf {
                    set_cell(&mut u, x, 50, Material::Wall);
                }
            }
            set_cell(&mut u, 60, 58, Material::Meteor);
            for tick in 0..200 {
                u.tick();
                if !shelf && tick == 25 {
                    u.splashes.clear();
                    // Out over the bank, as a pool that was larger would have thrown them.
                    let air: Vec<_> = (0..u.cells.len()).filter(|&i| is_airborne(u.cells[i])).collect();
                    for i in air {
                        u.cells.swap(i, i + 30);
                    }
                }
            }
            let out = |i: usize| if shelf { i / 120 < 50 } else { i / 120 < 58 && i % 120 > 71 };
            let on = |kind: Material| u.cells.iter().enumerate().filter(|(i, c)| out(*i) && c.kind == kind as u8).map(|(_, c)| c.flags & FLAG_SCORCHED != 0).collect::<Vec<_>>();
            assert!(on(Material::Lava).is_empty(), "seed {seed}, shelf {shelf}: lava lies outside the pool");
            assert!(on(Material::Stone).iter().all(|&dark| dark), "seed {seed}, shelf {shelf}: rock with no scorch on it");
            scorched += on(Material::Stone).len();
        }
        assert!(scorched >= 40, "shelf {shelf}: only {scorched} cells came down as rock");
    }
}

/// A blob that has come down keeps its shape by the same bit that marks a whole shower's splash. Dug up again before
/// it melts in, it goes where the splash that digs it says.
#[test]
fn a_blob_dug_up_again_keeps_to_its_new_splash() {
    for big in [false, true] {
        let mut u = lava_pool(3, 10, 60);
        u.cells.iter_mut().filter(|c| c.kind == Material::Lava as u8).for_each(|c| c.flags |= FLAG_LUMP);
        let size = if big { LAVA_SHOWER } else { LAVA_ROCK };
        let splash = Splash { x: 60, y: 60, beat: 4, lava: true, size, reach: [30, 30], dug: 0, big, sprung: false, waiting: Vec::new() };
        let mut next = u.cells.clone();
        let flags = FLAG_AIRBORNE | if big { FLAG_BIG_SPLASH } else { 0 };
        assert!(u.lift_splash(&splash, 1, (60, 50), 5, flags, &mut next));
        assert_eq!(next[u.idx(60, 50)].flags & FLAG_BIG_SPLASH != 0, big);
    }
}
""")
fn("/// The splash leans out only as far","a_splash_fits_the_pool_it_is_in","""/// The splash leans out only as far as its pool goes, and in a wide one as far as it likes.
#[test]
fn a_splash_fits_the_pool_it_is_in() {
    for shower in [false, true] {
        let mut wide = [0, 0];
        for (west, east) in [(5, 40), (9, 40), (14, 14), (40, 9), (55, 55)] {
            let mut u = lava_pool(2, 20, 110);
            for y in 58..82 {
                for x in (0..60 - west).chain(61 + east..120) {
                    set_cell_state(&mut u, x as u32, y, Material::Stone, PEBBLE_AGE, 0, 0);
                }
            }
            if shower {
                u.paint(60, 20, 4, Material::Meteor as u8, 55);
            } else {
                set_cell(&mut u, 60, 58, Material::Meteor);
            }
            let mut widest = [0, 0];
            for _ in 0..160 {
                u.tick();
                assert!(u.splashes.iter().all(|splash| splash.reach == [west, east]), "{:?} for a pool of {west} and {east}", u.splashes[0].reach);
                for (x, _, _) in in_the_air(&u) {
                    widest = [widest[0].max(-x), widest[1].max(x)];
                }
            }
            // The round of a blob is up to three wide of its middle, which keeps two inside the bank.
            assert!(widest[0] <= west + 1 && widest[1] <= east + 1, "shower {shower}: it leans {widest:?} over a pool of {west} and {east}");
            wide = widest;
        }
        assert!(wide.iter().all(|&far| far >= 30), "shower {shower}: over a wide pool it leans only {wide:?}");
    }
}
""")
fn("/// Near a bank a blob with part","a_blob_goes_whole_or_not_at_all","""/// Half a blob is only a bit of lava. In a pool with too little lava for all of them, some stay behind, and in the
/// narrowest there is one alone, in the middle.
#[test]
fn a_blob_goes_whole_or_not_at_all() {
    let (mut whole, mut stayed) = (0, 0);
    for (deep, wide) in [(1, 4), (1, 8), (1, 30), (2, 14), (3, 8), (3, 60), (4, 4), (4, 40), (5, 14), (6, 24), (10, 4), (10, 14), (10, 60), (20, 4), (20, 100)] {
        for shower in [false, true] {
            let mut u = lava_pool(3, deep, wide);
            if shower {
                u.paint(60, 20, 4, Material::Meteor as u8, 55);
            } else {
                set_cell(&mut u, 60, 58, Material::Meteor);
            }
            let (mut most, mut size) = ([0; 7], 0);
            for _ in 0..120 {
                u.tick();
                size = size.max(u.splashes.iter().map(|splash| splash.size).max().unwrap_or(0));
                let mut now = [0; 7];
                for c in u.cells.iter().filter(|c| is_airborne(**c) && c.kind == Material::Lava as u8 && Spray::of(**c).is_lump()) {
                    now[(Spray::of(*c).part() - LAVA_CROWN) as usize] += 1;
                }
                most.iter_mut().zip(now).for_each(|(most, now)| *most = now.max(*most));
            }
            for (part, most) in most.into_iter().enumerate() {
                let full = lump_cells(LAVA_BLOBS.get(part).map_or(LAVA_BIG_SIZE[(size == LAVA_SHOWER) as usize], |blob| blob.3));
                // Now and then one finds something in its way.
                assert!(most == 0 || most + 1 >= full, "{deep} deep, {wide} wide, shower {shower}: blob {part} went up as {most} cells of {full}");
                whole += usize::from(most > 0);
                stayed += usize::from(most == 0);
            }
        }
    }
    assert!(whole >= 70 && stayed >= 70, "{whole} whole and {stayed} left behind");
}
""")
r("""            assert!(kept + 10 >= had, "{what}: {had} cells of lava became {kept}");""","""            assert!(kept + 5 >= had, "{what}: {had} cells of lava became {kept}");""")
open(F,"w").write(s)
F=".tmp/lavasplash/both.mjs"; s=open(F).read()
a="{ if (t >= sc.warm) { sc.act(paint, t - sc.warm); if"; assert s.count(a)==1
s=s.replace(a,"{ if (t < sc.warm) sc.act(paint, t - sc.warm); if (t >= sc.warm) { sc.act(paint, t - sc.warm); if"); open(F,"w").write(s)
