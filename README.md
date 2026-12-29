# Keep or kill

**How much did you spend on ads you could already have killed?**

One map of your ads. Drop an Ads Manager export and see which ads to kill, which to scale, and which are still too early to call.

![The map with an invented account](docs/screenshot.png)

**[Open it](https://marvin-code-hash.github.io/keep-or-kill/)**, or download `index.html`. There is nothing to install, and nothing you load is sent anywhere: the page blocks every network request.

## How to read it

Each dot is an ad: what it has spent, and what a sale cost.

At €80 a sale with a €30 target, an ad that has spent €80 may just be unlucky. At €160 it is not. That is why the two lines are curves: the more an ad has spent, the less luck can explain.

- **Kill**: bad luck gives a result this poor less than 1 time in 10.
- **Scale**: good luck gives a result this good less than 1 time in 10, and the ad has at least 3 sales.
- **Test**: too early. Point at the ad to see the spend that will settle it.

Drag the target line up or down and the map follows. It starts at your account average.

## Use your ads

In Ads Manager, open the Ads tab and export a CSV with amount spent and purchases, in English or French. End the dates about 3 days ago so late sales are in. A report split by day is added up. Exports from other platforms work if the columns are called ad name, spend and sales.

`examples/ads-export.csv` is the invented account the page opens with.

## The calculation

Sales are treated as random events around a steady pace (a Poisson process). For an ad with `n` sales:

- the kill line is the spend at which `n` sales or fewer has a 10% chance, at the reference cost per sale;
- the scale line is the spend at which `n` sales or more has a 10% chance, at the target.

The kill line uses your target or your account average, whichever is easier on the ad, so a strict target never kills an average ad. With no sale, the kill line is 2.3 times that cost.

The number at the top adds up what each killed ad spent after its line.

## Limits

- The 10% is for one look. Watched all the way to 10 times the target, about 1 in 4 ads that are exactly on target touch the kill line at some point.
- Sales are the ones your ad platform claims. Some would have happened without the ad.
- Late sales make recent ads look worse.
- It counts sales, not their value.
- The import was tested on invented exports only. If yours is refused, open an issue with the column names, never the figures.

## Development

    node build.js   # puts src/ and font/ inside index.html
    node test.js    # runs on the script inside index.html, the one people use

There are no dependencies. Edit the files in `src/`, never `index.html`.

## License

MIT. The Geist font is under the SIL Open Font License (`font/LICENSE.txt`). Not affiliated with Meta.
