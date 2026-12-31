// Alimentos básicos. Valores medios aproximados por 100 g: [nombre, kcal, proteína, carbohidratos, grasa, g por ración, ración]
const L = [
['Pechuga de pollo (cruda)',120,22.5,0,2.6,150,'pechuga'],['Muslo de pollo sin piel (crudo)',121,19.7,0,4.1],['Pechuga de pavo (cruda)',114,23.7,0,1.5],
['Ternera magra (cruda)',131,21.5,0,4.8],['Carne picada mixta (cruda)',220,18,0,16.5],['Lomo de cerdo (crudo)',143,21.4,0,5.7],['Jamón serrano',235,31,0,12],['Pavo en lonchas',100,18,2,2,20,'loncha'],
['Atún al natural (escurrido)',110,25,0,1,56,'lata'],['Atún en aceite (escurrido)',190,27,0,9,52,'lata'],['Salmón (crudo)',208,20.4,0,13.4],['Merluza (cruda)',80,17,0,1.3],['Gambas peladas (crudas)',85,20,0,.5],['Sardinas en aceite (escurridas)',208,24.6,0,11.5],
['Huevo',143,12.6,.7,9.5,55,'huevo'],['Clara de huevo',49,10.5,.7,.2,33,'clara'],['Tofu',125,13,2,7.5],
['Skyr natural',62,11,4,.2,150,'envase'],['Yogur griego natural',120,4.5,4.5,9.5,125,'envase'],['Yogur natural',60,3.7,4.7,3,125,'envase'],['Queso fresco batido 0 %',46,8,3.5,.1],
['Leche entera',63,3.1,4.7,3.6,250,'vaso'],['Leche semidesnatada',46,3.2,4.8,1.6,250,'vaso'],['Leche desnatada',35,3.3,4.9,.2,250,'vaso'],['Bebida de avena',45,1,7,1.4,250,'vaso'],
['Queso curado',400,25,.5,33,25,'cuña'],['Mozzarella fresca',240,18,1.5,18,125,'bola'],['Queso fresco de Burgos',175,12,3.5,12.5],
['Proteína whey en polvo',390,78,7,6,30,'cacito'],
['Arroz blanco (crudo)',355,7,79,.7],['Arroz blanco (cocido)',130,2.7,28.2,.3],['Pasta (cruda)',355,12.5,71,1.5],['Pasta (cocida)',155,5.6,30,.9],['Avena en copos',370,13.5,58.7,7],['Cuscús (crudo)',360,12.8,72,.6],['Quinoa (cruda)',368,14,60,6],
['Pan blanco (barra)',265,8.5,54,1.3],['Pan integral',245,10,42,3],['Pan de molde integral',245,9.5,41,3.5,28,'rebanada'],['Tortilla de trigo',305,8,50,7.5,60,'tortilla'],
['Patata (cruda)',77,2,16.5,.1,200,'patata'],['Boniato (crudo)',84,1.6,18,.1,200,'boniato'],
['Lentejas (crudas)',330,24.5,50,1.5],['Garbanzos cocidos (bote)',120,6.8,15,2.3],['Alubias cocidas (bote)',95,6.5,13,.5],['Hummus',270,7,11,21],
['Plátano',89,1.1,20.5,.3,110,'plátano'],['Manzana',52,.3,12,.2,170,'manzana'],['Naranja',45,.9,9.5,.1,170,'naranja'],['Mandarina',50,.8,11.5,.3,75,'mandarina'],['Fresas',33,.7,6,.3],['Arándanos',55,.7,12,.3],['Uvas',69,.7,17,.2],['Kiwi',58,1.1,12,.5,75,'kiwi'],['Aguacate',160,2,2,14.7,100,'medio'],
['Brócoli',34,2.8,4,.4],['Tomate',18,.9,2.7,.2,120,'tomate'],['Lechuga',15,1.4,1.5,.2],['Zanahoria',38,.9,7,.2,80,'zanahoria'],['Calabacín',17,1.2,2.2,.3],['Cebolla',38,1.1,7.6,.1],['Pimiento rojo',29,1,5,.3],['Judías verdes',30,1.8,4,.2],['Espinacas',23,2.9,1.4,.4],['Champiñones',22,3.1,2.3,.3],
['Aceite de oliva',900,0,0,100,10,'cucharada'],['Mantequilla',735,.7,.7,81,10,'porción'],['Mayonesa',690,1,2,75,15,'cucharada'],['Tomate frito',80,1.5,11,3],['Kétchup',105,1.2,24,.2,15,'cucharada'],
['Almendras',605,21,9.5,52,25,'puñado'],['Nueces',670,15,7,65,25,'puñado'],['Crema de cacahuete',610,26,13,50,15,'cucharada'],
['Miel',320,.4,80,0,10,'cucharadita'],['Azúcar',400,0,100,0,5,'cucharadita'],['Chocolate negro 85 %',590,11,19,48,10,'onza'],['Cerveza',43,.5,3.5,0,330,'lata'],['Vino tinto',85,.1,2.6,0,150,'copa'],['Refresco de cola',42,0,10.6,0,330,'lata'],
// Los nuevos, siempre al final: el id sale de la posición.
['Lentejas cocidas',116,9,12,.4],['Pechuga de pollo (cocinada)',165,31,0,3.6],
];
export const BASIC = L.map(([n, k, p, c, f, s = 0, sn = ''], i) => ({ id: 'b' + i, n, b: 'Básico', k, p, c, f, s, sn }));
