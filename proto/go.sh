W=${MOCKS:?set MOCKS to the folder with the mockups}
npx tsx proto/build.ts $W && npx tsx proto/shoot.ts $W ${1:-abc} 5 5:wide; cd shots; ffmpeg -v error -y -i p-a-home-5.png -i p-a-wide-5.png -i p-b-home-5.png -i p-b-wide-5.png -i p-c-home-5.png -i p-c-wide-5.png -filter_complex "[0][1]hstack[a];[2][3]hstack[b];[4][5]hstack[c];[a][b][c]vstack=3,scale=2000:-1" p.png
