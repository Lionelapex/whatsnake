# Models sent in by other people

Each model has its own folder here. Nothing in this folder is used by the app. The owner tests a model first, and only then moves it into the app.

The guide [Teach the model a new animal](../../docs/ADD-ANIMALS.md) explains what goes into a folder. Copy the text below into a file called `MODEL.md` in your folder and fill it in.

```markdown
# Name of the model

## What is new
Which animals did you add, or for which animals did you add photos? Give the scientific names.

## Photos
| Animal | iNaturalist number | Training | Validation | Test | Photographers |
|---|---|---|---|---|---|

Where do the photos come from, and which licences do they have?

## Training
- Started from:
- Exact command:
- Photo size, passes through the photos (epochs) and learning rate:
- Computer or graphics card, and how long it took:

## Scores
| | Live model | This model |
|---|---|---|
| Right animal first | | |
| Right animal in the top three | | |
| Dangerous snakes with a first answer that is not dangerous | | |
| Dangerous snakes that got no warning | | |
| Each new animal, right first | | |

## Weak spots
Which animals does it still mix up?

## Sources
For each new snake: a trustworthy link for its name, its area and its danger to people.
```
