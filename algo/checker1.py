def bit_not(n, numbits=400):
    return (1 << numbits) - 1 - n

n = int(input()) + 1

field = [input() for _ in range(n)]

# Вводим границы
k = int(input())

cache = []
total = 0
for i in range(k):
    m = int(input())
    dots = []
    dots2 = set()
    dotsm = 0
    mask = 0
    for j in range(m):
        x, y = map(int, input().split())
        dots.append((x, y))
        dots2.add((x, y))
        dotsm = dotsm | (1 << x * n + y)
    dots.append(dots[0])
    p = [[0 for _ in range(n)] for _ in range(n)]
    # Расчет внутренней площади многоугольника.
    # Основан на алгоритме с лучом, + ДП
    for x in range(n):
        if dots2.__contains__((x, 0)):
            a = dots.index((x, 0))
            xl = dots[a-1][0] - x
            xr = dots[a+1][0] - x

            if xl * xr == 0: # рядом с вертикалью
                if xl + xr == 1:
                    p[x][0] = 1
                else:
                    pass
            elif xl * xr == -1: # меняется
                p[x][0] = 1
            else: # не меняется
                pass

        for y in range(1, n):
            if dots2.__contains__((x, y)):
                a = dots.index((x, y))
                xl = dots[a-1][0] - x
                xr = dots[a+1][0] - x

                if xl * xr == 0: # рядом с вертикалью
                    if xl + xr == 1:
                        p[x][y] = p[x][y-1] + 1
                    else:
                        p[x][y] = p[x][y-1]
                elif xl * xr == -1: # меняется
                    p[x][y] = p[x][y-1] + 1
                else: # не меняется
                    p[x][y] = p[x][y-1]
                
            else:
                p[x][y] = p[x][y-1]
            if p[x][y] % 2 == 1:
                mask = mask | (1 << x * n + y)
    for j in dots:
        mask = mask & bit_not(dotsm)
    print(p, bin(mask))
    cache.append((dotsm, mask))
    total = total | mask

# Проверка последней границы

m = int(input())

x0, y0 = map(int, input())

for i in range(m):
    x, y = map(int, input())
    # Шаг только на единицу
    # Только один цвет
    # Не пересекается с собой
    # Не пересекается с другими
    
