#!/usr/bin/env python3
"""Regenera data/exercises.es.json descargando el dataset completo desde GitHub.
Usalo solo si el repo hasaneyldrm/exercises-dataset se actualiza con nuevos ejercicios.
Ejecutar desde la raíz del proyecto:  python tools/build_data.py"""
import json, os, urllib.request

URL = 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/data/exercises.json'
dst = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'exercises.es.json')

print('Descargando dataset…')
with urllib.request.urlopen(URL) as r:
    data = json.load(r)

slim = [{
    'id': e['id'],
    'name': e['name'],
    'body_part': e['body_part'],
    'equipment': e['equipment'],
    'target': e['target'],
    'muscle_group': e['muscle_group'],
    'secondary_muscles': e.get('secondary_muscles', []),
    'steps_es': e.get('instruction_steps', {}).get('es') or e.get('instruction_steps', {}).get('en', []),
    'image': e['image'],
    'gif': e['gif_url'],
} for e in data]
json.dump(slim, open(dst, 'w', encoding='utf-8'), ensure_ascii=False)
print(f'OK: {len(slim)} ejercicios → {dst}')
