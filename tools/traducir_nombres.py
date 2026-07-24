#!/usr/bin/env python3
"""Genera nombres en español para los ejercicios y los agrega como name_es
al archivo data/exercises.es.json. El diccionario se puede editar a gusto.
Ejecutar desde la raíz del proyecto:  python tools/traducir_nombres.py"""
import json, os, re

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(BASE, 'data', 'exercises.es.json')

# equipamiento que en inglés va adelante y en español va al final ("... con barra")
EQUIP_PREFIX = [
    ('olympic barbell', 'con barra olímpica'),
    ('ez barbell', 'con barra z'),
    ('ez-bar', 'con barra z'),
    ('trap bar', 'con barra hexagonal'),
    ('barbell', 'con barra'),
    ('dumbbells', 'con mancuernas'),
    ('dumbbell', 'con mancuernas'),
    ('kettlebell', 'con pesa rusa'),
    ('resistance band', 'con banda elástica'),
    ('band', 'con banda'),
    ('cable', 'en polea'),
    ('smith machine', 'en smith'),
    ('smith', 'en smith'),
    ('lever', 'en máquina'),
    ('leverage machine', 'en máquina'),
    ('sled', 'en trineo/prensa'),
    ('medicine ball', 'con bola medicinal'),
    ('stability ball', 'con pelota'),
    ('exercise ball', 'con pelota'),
    ('bosu ball', 'en bosu'),
    ('weighted', 'lastrado'),
    ('assisted', 'asistido'),
    ('suspended', 'en suspensión'),
    ('rope', 'con soga'),
    ('wheel', 'con rueda'),
    ('roller', 'con rodillo'),
]

# frases, de más larga a más corta (el orden importa)
PHRASES = [
    ('full range of motion', 'rango completo'),
    ('guillotine bench press', 'press de banca guillotina'),
    ('front chest squat', 'sentadilla frontal al pecho'),
    ('front shoulder raise', 'elevación frontal de hombro'),
    ('front plank', 'plancha frontal'),
    ('rear delt row', 'remo posterior'),
    ('rear delt raise', 'elevación posterior'),
    ('rear lunge', 'estocada hacia atrás'),
    ('side lunge', 'estocada lateral'),
    ('side bent', 'flexión lateral'),
    ('side bend', 'flexión lateral'),
    ('side plank', 'plancha lateral'),
    ('lateral pulldown', 'jalón lateral'),
    ('adductor stretch', 'estiramiento de aductores'),
    ('cross body crunch', 'crunch cruzado'),
    ('cross body hammer curl', 'curl martillo cruzado'),
    ('on stability ball', 'en pelota'),
    ('on exercise ball', 'en pelota'),
    ('on swiss ball', 'en pelota'),
    ('on bosu ball', 'en bosu'),
    ('on flat bench', 'en banco plano'),
    ('on bench', 'en banco'),
    ('with chair', 'con silla'),
    ('behind the neck', 'tras nuca'),
    ('behind neck', 'tras nuca'),
    ('close grip', 'agarre cerrado'),
    ('close-grip', 'agarre cerrado'),
    ('wide grip', 'agarre ancho'),
    ('wide-grip', 'agarre ancho'),
    ('reverse grip', 'agarre invertido'),
    ('reverse-grip', 'agarre invertido'),
    ('neutral grip', 'agarre neutro'),
    ('one arm', 'a un brazo'),
    ('one-arm', 'a un brazo'),
    ('single arm', 'a un brazo'),
    ('single-arm', 'a un brazo'),
    ('two arm', 'a dos brazos'),
    ('two-arm', 'a dos brazos'),
    ('one leg', 'a una pierna'),
    ('one-leg', 'a una pierna'),
    ('single leg', 'a una pierna'),
    ('single-leg', 'a una pierna'),
    ('two leg', 'a dos piernas'),
    ('self assisted', 'autoasistido'),
    ('self-assisted', 'autoasistido'),
    ('tricep dips', 'fondos de tríceps'),
    ('tricep dip', 'fondos de tríceps'),
    ('triceps dips', 'fondos de tríceps'),
    ('middle fly', 'aperturas medias'),
    ('low fly', 'aperturas bajas'),
    ('high fly', 'aperturas altas'),
    ('twisting', 'con giro'),
    ('rotational', 'con rotación'),
    ('backward', 'hacia atrás'),
    ('forward', 'hacia adelante'),
    ('inverse', 'inverso'),
    ('inner', 'interno'),
    ('outer', 'externo'),
    ('close-grip bench press', 'press de banca agarre cerrado'),
    ('wide-grip bench press', 'press de banca agarre ancho'),
    ('bench press', 'press de banca'),
    ('shoulder press', 'press de hombros'),
    ('military press', 'press militar'),
    ('overhead press', 'press sobre la cabeza'),
    ('floor press', 'press en el piso'),
    ('chest press', 'press de pecho'),
    ('leg press', 'prensa de piernas'),
    ('push press', 'push press'),
    ('romanian deadlift', 'peso muerto rumano'),
    ('stiff leg deadlift', 'peso muerto piernas rígidas'),
    ('stiff-leg deadlift', 'peso muerto piernas rígidas'),
    ('sumo deadlift', 'peso muerto sumo'),
    ('deadlift', 'peso muerto'),
    ('full squat', 'sentadilla profunda'),
    ('front squat', 'sentadilla frontal'),
    ('hack squat', 'sentadilla hack'),
    ('split squat', 'sentadilla búlgara'),
    ('jump squat', 'sentadilla con salto'),
    ('squat', 'sentadilla'),
    ('good morning', 'buenos días'),
    ('hip thrust', 'hip thrust'),
    ('glute bridge', 'puente de glúteos'),
    ('hip extension', 'extensión de cadera'),
    ('calf raise', 'elevación de talones'),
    ('calf press', 'prensa de gemelos'),
    ('lateral raise', 'elevaciones laterales'),
    ('front raise', 'elevaciones frontales'),
    ('leg raise', 'elevación de piernas'),
    ('knee raise', 'elevación de rodillas'),
    ('rear delt fly', 'aperturas posteriores'),
    ('reverse fly', 'aperturas invertidas'),
    ('fly', 'aperturas'),
    ('cross-over', 'cruce de poleas'),
    ('crossover', 'cruce de poleas'),
    ('bent over row', 'remo inclinado'),
    ('bent-over row', 'remo inclinado'),
    ('upright row', 'remo al mentón'),
    ('seated row', 'remo sentado'),
    ('t-bar row', 'remo en barra t'),
    ('row', 'remo'),
    ('lat pulldown', 'jalón al pecho'),
    ('pulldown', 'jalón'),
    ('pushdown', 'extensión de tríceps en polea'),
    ('pull-up', 'dominadas'),
    ('pull up', 'dominadas'),
    ('chin-up', 'dominadas supinas'),
    ('chin up', 'dominadas supinas'),
    ('muscle up', 'muscle up'),
    ('push-up', 'flexiones'),
    ('push up', 'flexiones'),
    ('sit-up', 'abdominales'),
    ('sit up', 'abdominales'),
    ('press sit-up', 'abdominales con press'),
    ('biceps curl', 'curl de bíceps'),
    ('bicep curl', 'curl de bíceps'),
    ('hammer curl', 'curl martillo'),
    ('preacher curl', 'curl predicador'),
    ('concentration curl', 'curl concentrado'),
    ('drag curl', 'curl de arrastre'),
    ('reverse curl', 'curl invertido'),
    ('wrist curl', 'curl de muñeca'),
    ('leg curl', 'curl femoral'),
    ('spider curl', 'curl araña'),
    ('zottman curl', 'curl zottman'),
    ('curl', 'curl'),
    ('triceps extension', 'extensión de tríceps'),
    ('tricep extension', 'extensión de tríceps'),
    ('leg extension', 'extensión de piernas'),
    ('back extension', 'extensión lumbar'),
    ('extension', 'extensión'),
    ('triceps dip', 'fondos de tríceps'),
    ('dips', 'fondos'),
    ('dip', 'fondos'),
    ('kickback', 'patada de tríceps'),
    ('skull crusher', 'rompecráneos'),
    ('shrug', 'encogimiento de hombros'),
    ('crunch', 'crunch'),
    ('plank', 'plancha'),
    ('russian twist', 'giro ruso'),
    ('twist', 'giro'),
    ('mountain climber', 'escaladores'),
    ('burpee', 'burpee'),
    ('jumping jack', 'jumping jacks'),
    ('jack jump', 'salto jack'),
    ('lunge', 'estocada'),
    ('step-up', 'subida al banco'),
    ('step up', 'subida al banco'),
    ('pullover', 'pullover'),
    ('face pull', 'face pull'),
    ('farmers walk', 'caminata del granjero'),
    ("farmer's walk", 'caminata del granjero'),
    ('stretch', 'estiramiento'),
    ('rotation', 'rotación'),
    ('rope climb', 'trepada de soga'),
    ('jump rope', 'salto a la soga'),
    ('high knee', 'rodillas altas'),
    ('jump', 'salto'),
    ('hold', 'isometría'),
    ('run', 'carrera'),
    ('running', 'carrera'),
    ('walking', 'caminando'),
    ('walk', 'caminata'),
    ('sprint', 'sprint'),
    ('march', 'marcha'),
    ('kick', 'patada'),
    ('bridge', 'puente'),
    ('raise', 'elevación'),
    ('press', 'press'),
    ('pull', 'jalón'),
    ('push', 'empuje'),
]

WORDS = {
    'range': 'rango', 'stirrups': 'estribos',
    'hammer': 'martillo', 'throw': 'lanzamiento', 'elbow': 'codo',
    'adduction': 'aducción', 'abduction': 'abducción', 'motion': 'movimiento',
    'rollerout': 'rollout', 'squatting': 'en sentadilla', 'adductor': 'aductores',
    'incline': 'inclinado', 'decline': 'declinado', 'flat': 'plano',
    'seated': 'sentado', 'standing': 'de pie', 'lying': 'acostado',
    'prone': 'boca abajo', 'supine': 'boca arriba', 'kneeling': 'arrodillado',
    'hanging': 'colgado', 'inverted': 'invertido', 'reverse': 'invertido',
    'alternate': 'alternado', 'alternating': 'alternado',
    'single-arm': 'a un brazo', 'one-arm': 'a un brazo', 'one arm': 'a un brazo',
    'single-leg': 'a una pierna', 'one-leg': 'a una pierna', 'one leg': 'a una pierna',
    'two-arm': 'a dos brazos', 'close-grip': 'agarre cerrado', 'close grip': 'agarre cerrado',
    'wide-grip': 'agarre ancho', 'wide grip': 'agarre ancho',
    'reverse-grip': 'agarre invertido', 'reverse grip': 'agarre invertido',
    'neutral-grip': 'agarre neutro', 'underhand': 'agarre supino', 'overhand': 'agarre prono',
    'behind the neck': 'tras nuca', 'behind neck': 'tras nuca',
    'overhead': 'sobre la cabeza', 'bodyweight': 'con peso corporal',
    'side': 'lateral', 'front': 'frontal', 'rear': 'posterior', 'back': 'espalda',
    'chest': 'pecho', 'shoulder': 'hombro', 'hip': 'cadera', 'neck': 'cuello',
    'wrist': 'muñeca', 'ankle': 'tobillo', 'knee': 'rodilla', 'torso': 'torso',
    'glute': 'glúteo', 'glutes': 'glúteos', 'hamstring': 'isquiotibiales',
    'hamstrings': 'isquiotibiales', 'quad': 'cuádriceps', 'quads': 'cuádriceps',
    'calf': 'gemelos', 'calves': 'gemelos', 'triceps': 'tríceps', 'biceps': 'bíceps',
    'forearm': 'antebrazo', 'forearms': 'antebrazos', 'abdominal': 'abdominal',
    'oblique': 'oblicuos', 'lower': 'inferior', 'upper': 'superior',
    'straight': 'recto', 'bent': 'flexionado', 'bent-over': 'inclinado',
    'half': 'medio', 'full': 'completo', 'deep': 'profundo', 'wide': 'ancho',
    'narrow': 'cerrado', 'high': 'alto', 'low': 'bajo', 'cross': 'cruzado',
    'circles': 'círculos', 'circle': 'círculo', 'circular': 'circular',
    'on bench': 'en banco', 'bench': 'banco', 'floor': 'en el piso', 'wall': 'en pared',
    'chair': 'silla', 'bar': 'barra', 'guillotine': 'guillotina',
    'archer': 'arquero', 'pistol': 'pistol', 'clap': 'con aplauso',
    'and': 'y', 'with': 'con', 'on': 'en', 'to': 'a', 'v.': 'v.',
}


# modificadores (ya en español) que se mueven al final del nombre
MODS_AL_FINAL = [
    'agarre cerrado', 'agarre ancho', 'agarre invertido', 'agarre neutro',
    'agarre supino', 'agarre prono', 'tras nuca',
    'a un brazo', 'a dos brazos', 'a una pierna', 'a dos piernas',
    'de pie', 'sentado', 'acostado', 'arrodillado', 'colgado',
    'boca abajo', 'boca arriba', 'inclinado', 'declinado',
    'alternado', 'invertido', 'con aplauso', 'con giro', 'con rotación',
    'medio', 'autoasistido', 'hacia atrás', 'hacia adelante',
    'lateral', 'frontal', 'posterior', 'guillotina', 'arquero',
    'cruzado', 'martillo', 'en sentadilla',
]

def mover_modificadores(texto):
    encontrados = []
    t = ' ' + texto + ' '
    for m in MODS_AL_FINAL:
        patron = ' ' + m + ' '
        if patron in t:
            t = t.replace(patron, ' ', 1)
            encontrados.append(m)
    t = re.sub(r'\s+', ' ', t).strip()
    if encontrados:
        t = (t + ' ' + ' '.join(encontrados)).strip()
    return t

def traducir(name):
    n = ' ' + name.lower().strip() + ' '
    n = re.sub(r'\((male|female)\)', '', n)
    n = n.replace('(', ' ').replace(')', ' ')
    sufijos = []
    seguir = True
    while seguir:
        seguir = False
        s = n.strip()
        for eq, tr in EQUIP_PREFIX:
            if s.startswith(eq + ' '):
                n = ' ' + s[len(eq):].strip() + ' '
                sufijos.append(tr)
                seguir = True
                break
    for en, es in PHRASES:
        n = n.replace(' ' + en + ' ', ' ' + es + ' ')
    tokens = n.split()
    tokens = [WORDS.get(t, WORDS.get(t.strip('-'), t)) for t in tokens]
    out = ' '.join(tokens)
    out = mover_modificadores(out)
    m = re.search(r'v\. ?\d+', out)
    if m:  # "v. 2" va al final del nombre, antes del equipamiento
        out = re.sub(r'\s+', ' ', out.replace(m.group(0), '')).strip() + ' ' + m.group(0)
    if sufijos:
        out = out + ' ' + ' '.join(sufijos)
    out = re.sub(r'\s+', ' ', out).strip()
    return out

data = json.load(open(DATA, encoding='utf-8'))
for e in data:
    e['name_es'] = traducir(e['name'])
json.dump(data, open(DATA, 'w', encoding='utf-8'), ensure_ascii=False)
print(f"OK: {len(data)} nombres traducidos")
for e in data[:0]:
    pass
