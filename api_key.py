"""Legacy OpenAI configuration. Set credentials only in the process environment."""
import os
API_KEY = os.environ.get('OPENAI_API_KEY', '')
