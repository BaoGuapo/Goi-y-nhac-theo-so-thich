from jinja2 import Environment, FileSystemLoader
import os

try:
    env = Environment(loader=FileSystemLoader('templates'))
    template = env.get_template('index.html')
    print("Template loaded successfully")
except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()
