import { APIEmbed, Message, Snowflake } from "discord.js";
import { Canvas, Image, CanvasRenderingContext2D as NodeCanvasRenderingContext2D, createCanvas } from "canvas";
import OpenAI from 'openai';
import { randChoice, randInt, LanguageGenerator } from "evanw555.js";
import { AnonymousSubmission, GoodMorningConfig } from "./types";
import { toCircle } from "node-canvas-utils";

import { CONFIG, AUTH } from './constants';

interface Coordinates {
    x: number,
    y: number
}

export function validateConfig(config: GoodMorningConfig): void {
    if (config.goodMorningChannelId === undefined) {
        console.log('No goodMorningChannelId is set in the config, aborting...');
        process.exit(1);
    }
    if (config.goodMorningMessageProbability === undefined) {
        config.goodMorningMessageProbability = 1;
    }
    if (config.replyViaReactionProbability === undefined) {
        config.replyViaReactionProbability = 0;
    }
}

/**
 * @returns YouTube video ID from the given text (may contain more text than just a URL), or undefined if no ID detected
 */
export function extractYouTubeId(text?: string): string | undefined {
    if (!text) {
        return undefined;
    }
    const url = text.split(/(vi\/|v=|\/v\/|youtu\.be\/|\/embed\/|\/shorts\/)/);
    const result = (url[2] !== undefined) ? url[2].split(/[^0-9a-z_\-]/i)[0] : url[0];
    if (result && result.match(/^[a-zA-Z0-9_-]+$/)) {
        return result;
    }
    return undefined;
  }

/**
 * Returns true if the given message contains a video or (potentially animated) GIF.
 */
export function hasVideo(msg: Message): boolean {
    return msg.attachments?.some(x => x.contentType?.includes('video/') || x.contentType === 'image/gif')
        || msg.embeds?.some(x => x.video)
        // Next to manually check for YouTube links since apparently the embeds check doesn't always work...
        || msg.content.includes('https://youtu.be/')
        || msg.content.includes('https://youtube.com/')
        || msg.content.includes('https://www.youtube.com/')
        || msg.content.includes('https://m.youtube.com/');
}

/**
 * React to the given message with some emoji (or an emoji randomly selected from a list of emojis).
 */
export async function reactToMessage(msg: Message, emoji: string | string[]): Promise<void> {
    if (emoji) {
        await new Promise(r => setTimeout(r, randInt(0, 1750)));
        if (Array.isArray(emoji) && emoji.length > 0) {
            // If the input is a list of emojis, use a random emoji from that list
            const singleEmoji: string = randChoice(...emoji);
            await msg.react(singleEmoji);
        } else if (typeof emoji === 'string') {
            // If the input is a single string, react using just that emoji
            await msg.react(emoji);
        }
    }
}

// TODO: Export to common util library
export function getOrderingUpset(upsetter: Snowflake, before: Snowflake[], after: Snowflake[]): Snowflake[] {
    const beforeIndex: number = before.indexOf(upsetter);
    const afterIndex: number = after.indexOf(upsetter);
    const beforeAll: Set<Snowflake> = new Set(before);
    const beforeInferiors: Set<Snowflake> = new Set(before.slice(beforeIndex + 1));
    const afterInferiors: Snowflake[] = after.slice(afterIndex + 1);
    // "Upsets" defined as the set of all inferiors that were previously not inferiors (yet were still in the game)
    return afterInferiors.filter(x => !beforeInferiors.has(x) && beforeAll.has(x));
}

// TODO: Export to common util library
export function getOrderingUpsets(before: Snowflake[], after: Snowflake[]): Record<Snowflake, Snowflake[]> {
    const results: Record<Snowflake, Snowflake[]> = {};
    after.forEach(x => {
        const upsettees: Snowflake[] = getOrderingUpset(x, before, after);
        if (upsettees && upsettees.length > 0) {
            results[x] = upsettees;
        }
    });
    return results;
}

/**
 * TODO: This is experimental
 */
export function revealLettersGeometric(input: string): string {
    const letters: string[] = input.split('');
    let result = letters.shift() ?? '';
    while (letters.length > 0) {
        const p = letters.length / input.length;
        if (Math.random() < p) {
            result += letters.shift();
        } else {
            break;
        }
    }
    return result;
}

export function toSubmissionEmbed(submission: AnonymousSubmission): APIEmbed {
    const embed: APIEmbed = {};
    if (submission.text) {
        embed.description = submission.text;
    }
    if (submission.url) {
        embed.image = { url: submission.url };
    }
    return embed;
}

export function toSubmission(message: Message): AnonymousSubmission {
    const submission: AnonymousSubmission = {};
    if (message.content.trim()) {
        submission.text = message.content.trim();
    }
    if (message.attachments.size === 1) {
        const attachment = message.attachments.first();
        if (attachment) {
            if (attachment.contentType) {
                if (attachment.contentType === 'image/gif') {
                    throw new Error('No GIFs, buddy!');
                }
                if (attachment.contentType.startsWith('video')) {
                    throw new Error('No videos, pal!');
                }
                if (!attachment.contentType.startsWith('image')) {
                    throw new Error('Didn\'t you mean to send me an image?');
                }
                submission.url = attachment.url;
            } else {
                throw new Error('Hmmmm I can\'t see the content type of your attachment... tell the admin about this');
            }
        } else {
        throw new Error('Hmmmm I don\'t see your attachment... tell the admin about this');
        }
    } else if (message.attachments.size > 1) {
        throw new Error('Hey! Too many attachments, wise guy');
    }
    return submission;
}

/**
 * @returns The user IDs of all non-bot users directly mentioned in this message (replying doesn't count as a mention)
 */
export function getMessageMentions(msg: Message): Snowflake[] {
    return msg.mentions.parsedUsers.toJSON().filter(u => !u.bot).map(u => u.id);
}

interface ScaledPointsInputEntry {
    userId: Snowflake,
    rank: number
}

interface ScaledPointsOutputEntry extends ScaledPointsInputEntry {
    points: number
}

interface ScaledPointsOptions {
    baseline?: number,
    maxPoints?: number,
    order?: number
}

export function getSimpleScaledPoints(userIds: Snowflake[], options?: ScaledPointsOptions): ScaledPointsOutputEntry[] {
    return getScaledPoints(userIds.map((userId, i) => ({ userId, rank: i + 1 })), options);
}

export function getScaledPoints(entries: { userId: Snowflake, rank: number }[], options?: ScaledPointsOptions): ScaledPointsOutputEntry[] {
    const baseline: number = options?.baseline ?? CONFIG.defaultAward;
    const maxPoints: number = options?.maxPoints ?? CONFIG.defaultAward;
    const order: number = options?.order ?? 1;

    const n = entries.length;

    const results: ScaledPointsOutputEntry[] = [];
    for (const entry of entries) {
        const userId = entry.userId;
        const rank = entry.rank;
        const x = 1 - ((rank - 1) / (n - 1));
        const points = baseline + (maxPoints - baseline) * Math.pow(x, order);
        results.push({
            userId,
            points,
            rank
        });
    }

    return results;
}

// TODO: Move to common library
export function drawBackground(context: NodeCanvasRenderingContext2D, image: Canvas | Image) {
    const widthRatio = context.canvas.width / image.width;
    const heightRatio = context.canvas.height / image.height;
    const resizeFactor = Math.max(widthRatio, heightRatio);
    const resizedWidth = image.width * resizeFactor;
    const resizedHeight = image.height * resizeFactor;
    const x = (context.canvas.width - resizedWidth) / 2;
    const y = (context.canvas.height - resizedHeight) / 2;
    context.save();
    context.globalCompositeOperation = 'destination-over';
    context.drawImage(image, x, y, resizedWidth, resizedHeight);
    context.restore();
}

// TODO: Move to common library
export function renderArrow(context: CanvasRenderingContext2D, from: Coordinates, to: Coordinates, options?: { thickness?: number, tipLength?: number, fillStyle?: string, strokeStyle?: string, tailPadding?: number, tipPadding?: number }): {
    tail: Coordinates,
    center: Coordinates,
    head: Coordinates,
    length: number
} {
    const getPointRelative = (point: Coordinates, distance: number, angle: number): Coordinates => {
        const { x, y } = point;
        const dx = distance * Math.cos(angle);
        const dy = distance * Math.sin(angle);
        return {
            x: x + dx,
            y: y + dy
        };
    };

    const tailPadding = options?.tailPadding ?? 0;
    const tipPadding = options?.tipPadding ?? 0;

    const t = options?.thickness ?? 10;
    const l = distance(from, to) - tailPadding - tipPadding;
    const tl = options?.tipLength ?? t;
    const tt = t * 2;

    // Handle the special case of a zero-length arrow
    if (l <= 0) {
        return {
            tail: from,
            head: to,
            length: distance(from, to),
            center: {
                x: Math.round((from.x + to.x) / 2),
                y: Math.round((from.y + to.y) / 2)
            }
        };
    }

    const theta = Math.atan2(to.y - from.y, to.x - from.x);
    const hpi = Math.PI / 2;

    const trueFrom = getPointRelative(from, tailPadding, theta);
    const trueTo = getPointRelative(to, -tailPadding, theta);

    const rear1 = getPointRelative(trueFrom, t / 2, theta + hpi);
    const rear2 = getPointRelative(trueFrom, t / 2, theta - hpi);
    const notch1 = getPointRelative(rear1, l - tl, theta);
    const notch2 = getPointRelative(rear2, l - tl, theta);
    const side1 = getPointRelative(notch1, (tt - t) / 2, theta + hpi);
    const side2 = getPointRelative(notch2, (tt - t) / 2, theta - hpi);
    const tip = trueTo;

    context.beginPath();
    context.moveTo(rear1.x, rear1.y);
    context.lineTo(notch1.x, notch1.y);
    context.lineTo(side1.x, side1.y);
    context.lineTo(tip.x, tip.y);
    context.lineTo(side2.x, side2.y);
    context.lineTo(notch2.x, notch2.y);
    context.lineTo(rear2.x, rear2.y);
    context.lineTo(rear1.x, rear1.y);
    context.closePath();

    context.fillStyle = options?.fillStyle ?? 'white';
    context.fill();
    context.strokeStyle = options?.strokeStyle ?? 'black';
    context.lineWidth = 2;
    context.stroke();

    return {
        tail: trueFrom,
        center: {
            x: Math.round((trueFrom.x + trueTo.x) / 2),
            y: Math.round((trueFrom.y + trueTo.y) / 2)
        },
        head: trueTo,
        length: distance(trueFrom, trueTo)
    };
}

// TODO: Move to common library
export function distance(a: Coordinates, b: Coordinates): number {
    return Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2));
}

// TODO: Can we move this to a common library?
// TODO: This isn't perfect, can it be improved?
export function quantify(quantity: number, noun: string, options?: { bold?: boolean }): string {
    const bold = options?.bold ?? true;
    let result = '';
    if (bold) {
        result += `**${quantity}**`;
    } else {
        result += `${quantity}`;
    }
    if (quantity === 1) {
        result += ` ${noun}`;
    } else if (noun.endsWith('y')) {
        result += ` ${noun.replace(/y$/, 'ies')}`;
    } else {
        result += ` ${noun}s`;
    }
    return result;
}

/**
 * Generates text with a config-less language generator object.
 */
export function text(input: string, variables?: Record<string, string>): string {
    const generator = new LanguageGenerator({});
    return generator.generate(input, variables);
}

/**
 * Using some text prompt, use OpenAI to generate a text response.
 * // TODO: The completions API is deprecated now. GET RID OF IT!!!
 */
export async function generateWithAi(prompt: string): Promise<string> {
    const openai = new OpenAI({
        apiKey: AUTH.openAiKey
    });
    const response = await openai.completions.create({
        model: "gpt-5.6-terra",
        prompt,
        temperature: 0.9,
        max_tokens: 256,
        top_p: 1,
        frequency_penalty: 0,
        presence_penalty: 0
    });
    return response.choices[0].text;
}

export async function generateSynopsisWithAi(story: string): Promise<string> {
    return await generateWithResponsesAi('I am showing you a story told in turn by several different storytellers. '
        + 'Please give a short synopsis of the story, speculate on the backstory or potential future of one of the characters, and provide an honest opinion of whether this was a compelling "good morning" story. '
        + 'Do not "respond" to me or my instructions, give your thoughts as though you are initiating a dialogue with the storytellers after hearing the story. '
        + 'Respond in plaintext with plain language. Do not exceed 150 words.',
        story);
}

export async function generateWithResponsesAi(instructions: string, input: string): Promise<string> {
    const openai = new OpenAI({
        apiKey: AUTH.openAiKey
    });
    const response = await openai.responses.create({
        model: "gpt-5.6-terra",
        instructions,
        input
    });
    return response.output_text
}

/**
 * Given a list of string options, a specified length, and the specified number of sequential repeats to avoid,
 * generates an N-length random sequences of string options without letting the same elements be within M indices of each other.
 * @param choices Choices to use when populating each element
 * @param m Number of recent elements to avoid using
 * @param n Length of output list
 * @returns Random nonsequential sequence of strings
 */
// TODO: Move to common library
export function generateRandomNonsequentialSequence<T>(choices: T[], m: number, n: number) {
    const result: T[] = [];
    for (let i = 0; i < n; i++) {
        const banned = result.slice(-m);
        const validChoices = choices.filter(o => !banned.includes(o));
        const element = validChoices[Math.floor(Math.random() * validChoices.length)];
        result.push(element);
    }
    return result;
}

// TODO: Move to common library
export function withAn(input: string): string {
    if ('aeiou'.includes(input.replace(/[^0-9a-z]/gi, '').toLowerCase().charAt(0))) {
        return `an ${input}`;
    }
    return `a ${input}`;
}

// TODO: Move to common library
export function getRelativeDotwCalendarDate(date: Date): string {
    const dotm = date.getDate();
    const n = Math.floor((dotm - 1) / 7) + 1;
    const dotws: string[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    // e.g. 3rd Thursday of November is "11/thu3"
    return `${date.getMonth() + 1}/${dotws[date.getDay()]}${n}`
}

// TODO: Move to common library
export function toRingOfCircles(images: (Image | Canvas)[], options?: { expandCanvas?: boolean, baseRatio?: number }): Canvas {
    // Validate there are any images at all
    // If it's just one image, draw as circle
    if (images.length === 1) {
        return toCircle(images[0]);
    }
    // Circles should be two-thirds the width of the canvas
    const maxImageWidth = Math.max(...images.map(i => Math.min(i.width, i.height)));
    const baseRatio = options?.baseRatio ?? 0.5;
    const ratio = baseRatio + (1 - baseRatio) * (2 / (images.length + 4));
    let canvasWidth: number, circleWidth: number;
    // If expanding canvas, keep circles the same size, but spread them out more as the number of images increase
    if (options?.expandCanvas) {
        circleWidth = maxImageWidth;
        canvasWidth = Math.round(maxImageWidth / ratio);
    }
    // Otherwise, shrink circles to fit inside canvas, shrinking more as the number of images increases
    else {
        canvasWidth = maxImageWidth;
        circleWidth = Math.round(ratio * canvasWidth);
    }
    const offset = (canvasWidth - circleWidth) / 2;
    const n = images.length;
    const canvas = createCanvas(canvasWidth, canvasWidth);
    const c = canvas.getContext('2d');
    // Draw the images evenly spaced around the center point
    for (let i = 0; i < n; i++) {
        const image = images[i];
        const angle = (i / n) * Math.PI * 2
            // Add 225 degrees just to shift it diagonally
            + (1.25 * Math.PI);
        const x = (canvasWidth / 2) + Math.round(offset * Math.cos(angle));
        const y = (canvasWidth / 2) + Math.round(offset * Math.sin(angle));
        // Draw the image at this coordinate
        const circleImage = toCircle(image);
        c.drawImage(circleImage, Math.round(x - (circleWidth / 2)), Math.round(y - (circleWidth / 2)), circleWidth, circleWidth);
    }
    return canvas;
}