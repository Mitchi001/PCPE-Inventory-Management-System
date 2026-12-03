<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'github_models' => [
        'enabled' => env('GITHUB_MODELS_ENABLED', false),
        'token' => env('GITHUB_MODELS_TOKEN'),
        'endpoint' => env('GITHUB_MODELS_ENDPOINT', 'https://models.github.ai/inference/chat/completions'),
        'model' => env('GITHUB_MODELS_MODEL', 'microsoft/phi-4'),
        'api_version' => env('GITHUB_MODELS_API_VERSION', '2026-03-10'),
        'timeout' => (int) env('GITHUB_MODELS_TIMEOUT', 20),
        'temperature' => (float) env('GITHUB_MODELS_TEMPERATURE', 0.2),
        'max_tokens' => (int) env('GITHUB_MODELS_MAX_TOKENS', 280),
    ],

    'ai_narratives' => [
        'provider' => env('AI_NARRATIVE_PROVIDER', 'gemini'),
    ],

    'gemini' => [
        'enabled' => env('GEMINI_ENABLED', true),
        'api_key' => env('GEMINI_API_KEY'),
        'endpoint' => 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
        'model' => env('GEMINI_MODEL', 'gemini-3.5-flash-lite'),
        'timeout' => (int) env('GEMINI_TIMEOUT', 30),
        'max_tokens' => (int) env('GEMINI_MAX_TOKENS', 2048),
    ],

    'openai' => [
        'enabled' => env('OPENAI_ENABLED', true),
        'api_key' => env('OPENAI_API_KEY'),
        'endpoint' => env('OPENAI_RESPONSES_ENDPOINT', 'https://api.openai.com/v1/responses'),
        'model' => env('OPENAI_MODEL', 'gpt-5-mini'),
        'timeout' => (int) env('OPENAI_TIMEOUT', 30),
        'max_output_tokens' => (int) env('OPENAI_MAX_OUTPUT_TOKENS', 360),
    ],

];
